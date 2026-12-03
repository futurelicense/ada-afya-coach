-- Subscriptions, checkout holds and server-owned gamification
--   * subscriptions can be cancelled at period end, and lapsed ones expire
--   * meal orders and trainer bookings are created through locking RPCs so two
--     buyers cannot both check out the last item or the same slot
--   * abandoned pending checkouts are removed
--   * gamification rows are derived on the server; clients can only read them

-- ── 1. Cancel at period end + expiry ────────────────────────
alter table public.subscriptions
  add column if not exists cancel_at_period_end boolean not null default false;

-- Ends every active subscription whose paid period is over and returns the
-- member to the free plan. Entitlement checks already ignore lapsed rows; this
-- keeps subscriptions.status and profiles.plan truthful.
create or replace function public.expire_lapsed_subscriptions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_users uuid[];
begin
  with lapsed as (
    update public.subscriptions
       set status = case when cancel_at_period_end then 'cancelled' else 'expired' end,
           updated_at = now()
     where status = 'active'
       and ends_at is not null
       and ends_at < now()
    returning user_id
  )
  select array_agg(distinct user_id) into v_users from lapsed;

  if v_users is null then
    return 0;
  end if;

  update public.profiles p
     set plan = 'free'
   where p.id = any(v_users)
     and p.plan is distinct from 'free'
     and not exists (
       select 1 from public.subscriptions s
        where s.user_id = p.id and s.status = 'active'
     );

  return coalesce(array_length(v_users, 1), 0);
end;
$$;

revoke all on function public.expire_lapsed_subscriptions() from public, anon, authenticated;
grant execute on function public.expire_lapsed_subscriptions() to service_role;

-- ── 2. Meal orders: reserve stock while a checkout is open ──
-- Stock is only decremented when a payment is fulfilled, so an open checkout
-- holds its items for 30 minutes. Menu rows are locked in id order, which
-- serializes concurrent checkouts for the same dish.
create or replace function public.create_meal_order(
  p_user_id   uuid,
  p_vendor_id uuid,
  p_items     jsonb,
  p_subtotal  integer,
  p_delivery  integer,
  p_total     integer,
  p_address   text,
  p_notes     text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item     record;
  v_reserved integer;
  v_left     integer;
  v_id       uuid;
begin
  if auth.role() <> 'service_role' then
    raise exception using errcode = '42501', message = 'service role required';
  end if;
  if p_user_id is null or p_vendor_id is null
     or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception using errcode = '22023', message = 'user, vendor and items are required';
  end if;

  perform 1
     from public.vendor_menu_items mi
    where mi.vendor_id = p_vendor_id
      and mi.id in (
        select nullif(e->>'menu_item_id', '')::uuid from jsonb_array_elements(p_items) e
      )
    order by mi.id
      for update;

  for v_item in
    select mi.id, mi.name, mi.quantity, mi.available, req.qty
      from (
        select nullif(e->>'menu_item_id', '')::uuid as id,
               sum(coalesce((e->>'qty')::integer, 1))::integer as qty
          from jsonb_array_elements(p_items) e
         group by 1
      ) req
      join public.vendor_menu_items mi
        on mi.id = req.id and mi.vendor_id = p_vendor_id
     order by mi.id
  loop
    if not v_item.available then
      raise exception using
        errcode = 'P0001',
        message = format('OUT_OF_STOCK: "%s" is currently unavailable', v_item.name);
    end if;

    if v_item.quantity is not null then
      -- Held by other members' open checkouts. The buyer's own abandoned
      -- attempt must not block their retry.
      select coalesce(sum(coalesce((e->>'qty')::integer, 1)), 0)::integer
        into v_reserved
        from public.orders o
        cross join lateral jsonb_array_elements(o.items) e
       where o.vendor_id = p_vendor_id
         and o.status = 'pending'
         and o.user_id <> p_user_id
         and o.created_at > now() - interval '30 minutes'
         and e->>'menu_item_id' = v_item.id::text;

      v_left := greatest(v_item.quantity - v_reserved, 0);
      if v_left < v_item.qty then
        raise exception using
          errcode = 'P0001',
          message = case
            when v_left = 0 then format('OUT_OF_STOCK: "%s" is sold out or held in another checkout', v_item.name)
            else format('OUT_OF_STOCK: Only %s of "%s" left', v_left, v_item.name)
          end;
      end if;
    end if;
  end loop;

  insert into public.orders (
    user_id, vendor_id, items, subtotal_naira, delivery_fee_naira,
    total_naira, status, delivery_address, notes
  )
  values (
    p_user_id, p_vendor_id, p_items, p_subtotal, p_delivery,
    p_total, 'pending', coalesce(p_address, ''), coalesce(p_notes, '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_meal_order(uuid, uuid, jsonb, integer, integer, integer, text, text)
  from public, anon, authenticated;
grant execute on function public.create_meal_order(uuid, uuid, jsonb, integer, integer, integer, text, text)
  to service_role;

-- ── 3. Trainer bookings: one checkout per slot ──────────────
-- A slot is taken by a paid session, or by another member's checkout opened in
-- the last 30 minutes, within the hour either side. The advisory lock
-- serializes checkouts for one trainer.
create or replace function public.create_trainer_booking(
  p_user_id      uuid,
  p_trainer_id   uuid,
  p_session_type text,
  p_scheduled_at timestamptz,
  p_duration     integer,
  p_amount       integer,
  p_notes        text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.role() <> 'service_role' then
    raise exception using errcode = '42501', message = 'service role required';
  end if;
  if p_user_id is null or p_trainer_id is null or p_scheduled_at is null then
    raise exception using errcode = '22023', message = 'user, trainer and time are required';
  end if;

  perform pg_advisory_xact_lock(hashtext('wefit_trainer:' || p_trainer_id::text));

  if exists (
    select 1 from public.bookings b
     where b.trainer_id = p_trainer_id
       and b.scheduled_at > p_scheduled_at - interval '60 minutes'
       and b.scheduled_at < p_scheduled_at + interval '60 minutes'
       and (
         b.status = 'confirmed'
         or (
           b.status = 'pending'
           and b.user_id <> p_user_id
           and b.created_at > now() - interval '30 minutes'
         )
       )
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'SLOT_TAKEN: That time is already booked or being booked. Please choose another slot.';
  end if;

  insert into public.bookings (
    user_id, trainer_id, session_type, scheduled_at,
    duration_minutes, amount_naira, status, notes
  )
  values (
    p_user_id, p_trainer_id, p_session_type, p_scheduled_at,
    p_duration, p_amount, 'pending', coalesce(p_notes, '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_trainer_booking(uuid, uuid, text, timestamptz, integer, integer, text)
  from public, anon, authenticated;
grant execute on function public.create_trainer_booking(uuid, uuid, text, timestamptz, integer, integer, text)
  to service_role;

-- ── 4. Abandoned checkouts ──────────────────────────────────
-- Holds lapse after 30 minutes; the rows themselves are kept for 48 hours so a
-- slow payment (bank transfer, USSD) can still be matched and fulfilled.
create or replace function public.cleanup_abandoned_checkouts()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer := 0;
  v_rows  integer;
begin
  delete from public.orders
   where status = 'pending' and created_at < now() - interval '48 hours';
  get diagnostics v_rows = row_count;
  v_total := v_total + v_rows;

  delete from public.bookings
   where status = 'pending' and created_at < now() - interval '48 hours';
  get diagnostics v_rows = row_count;
  v_total := v_total + v_rows;

  delete from public.gym_memberships
   where status = 'pending' and created_at < now() - interval '48 hours';
  get diagnostics v_rows = row_count;
  v_total := v_total + v_rows;

  delete from public.influencer_partnerships
   where status = 'pending' and created_at < now() - interval '48 hours';
  get diagnostics v_rows = row_count;
  v_total := v_total + v_rows;

  return v_total;
end;
$$;

revoke all on function public.cleanup_abandoned_checkouts() from public, anon, authenticated;
grant execute on function public.cleanup_abandoned_checkouts() to service_role;

-- ── 5. Server-owned gamification ────────────────────────────
-- points = 100 per completed workout + challenge reward points.
alter table public.gamification
  add column if not exists bonus_points integer not null default 0;

create or replace function public.sync_gamification_for_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count   integer;
  v_last    date;
  v_longest integer;
  v_current integer;
begin
  if p_user_id is null then
    return;
  end if;

  select count(*)::integer, max(w.date::date)
    into v_count, v_last
    from public.workout_sessions w
   where w.user_id = p_user_id and w.completed = true;

  with days as (
    select distinct w.date::date as d
      from public.workout_sessions w
     where w.user_id = p_user_id and w.completed = true
  ),
  islands as (
    select d, d - (row_number() over (order by d))::integer as grp from days
  ),
  runs as (
    select count(*)::integer as len, max(d) as end_date from islands group by grp
  )
  select coalesce(max(len), 0),
         coalesce(max(len) filter (where end_date in (current_date, current_date - 1)), 0)
    into v_longest, v_current
    from runs;

  update public.gamification g
     set points         = v_count * 100 + coalesce(g.bonus_points, 0),
         level          = (v_count * 100 + coalesce(g.bonus_points, 0)) / 1000 + 1,
         current_streak = v_current,
         longest_streak = v_longest,
         last_active    = coalesce(v_last, g.last_active),
         updated_at     = now()
   where g.user_id = p_user_id;

  -- Never recreate a row for an account that is being deleted: this also runs
  -- from the workout_sessions delete trigger during the auth.users cascade.
  if not found and exists (select 1 from auth.users u where u.id = p_user_id) then
    insert into public.gamification (
      user_id, points, level, current_streak, longest_streak, last_active, updated_at
    )
    values (
      p_user_id, v_count * 100, v_count * 100 / 1000 + 1, v_current, v_longest, v_last, now()
    )
    on conflict (user_id) do nothing;
  end if;
end;
$$;

create or replace function public.gamification_workout_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.sync_gamification_for_user(old.user_id);
  else
    perform public.sync_gamification_for_user(new.user_id);
    if tg_op = 'UPDATE' and old.user_id is distinct from new.user_id then
      perform public.sync_gamification_for_user(old.user_id);
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists gamification_workout_changed on public.workout_sessions;
create trigger gamification_workout_changed
  after insert or update or delete on public.workout_sessions
  for each row execute function public.gamification_workout_changed();

revoke all on function public.sync_gamification_for_user(uuid) from public, anon, authenticated;
revoke all on function public.gamification_workout_changed() from public, anon, authenticated;

-- Challenge rewards. The 018 version wrote text[] values into the jsonb
-- earned_badges column and added reward points to the derived points column.
-- Rewards now accumulate in bonus_points; the badge name stays on the activity
-- feed entry and the participant row. Everything else is unchanged from 018.
create or replace function public.community_refresh_user_progress(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_participant record;
  v_progress integer;
  v_completed_now boolean;
  v_username text;
begin
  select coalesce(nullif(trim(p.name), ''), 'Member')
    into v_username
    from public.profiles p
   where p.id = p_user_id;
  v_username := coalesce(v_username, 'Member');

  for v_participant in
    select cp.id,
           cp.challenge_id,
           cp.current_value,
           cp.completed_at,
           cp.reward_awarded_at,
           c.title,
           c.target_value,
           greatest(coalesce(c.reward_points, 0), 0) as reward_points,
           c.badge_name
      from public.challenge_participants cp
      join public.community_challenges c on c.id = cp.challenge_id
     where cp.user_id = p_user_id
       and c.is_active = true
       and c.starts_at <= now()
     for update of cp
  loop
    v_progress := public.community_calculate_challenge_progress(
      v_participant.challenge_id,
      p_user_id
    );
    v_completed_now :=
      v_progress >= v_participant.target_value
      and v_participant.reward_awarded_at is null;

    update public.challenge_participants
       set current_value = case
             when reward_awarded_at is not null
               then greatest(current_value, v_progress, v_participant.target_value)
             else v_progress
           end,
           completed_at = case
             when v_progress >= v_participant.target_value
               then coalesce(completed_at, now())
             when reward_awarded_at is null
               then null
             else completed_at
           end,
           reward_awarded_at = case
             when v_completed_now then now()
             else reward_awarded_at
           end
     where id = v_participant.id;

    if v_completed_now then
      insert into public.gamification (user_id, bonus_points, updated_at)
      values (p_user_id, v_participant.reward_points, now())
      on conflict (user_id) do update
        set bonus_points = coalesce(gamification.bonus_points, 0) + excluded.bonus_points,
            updated_at = now();

      perform public.sync_gamification_for_user(p_user_id);

      insert into public.activity_feed (
        user_id,
        username,
        action_type,
        action_description,
        metadata,
        event_key
      )
      values (
        p_user_id,
        v_username,
        'challenge',
        format('completed the %s challenge', v_participant.title),
        jsonb_build_object(
          'challenge_id', v_participant.challenge_id,
          'reward_points', v_participant.reward_points,
          'badge_name', v_participant.badge_name
        ),
        'challenge:' || v_participant.challenge_id::text || ':user:' || p_user_id::text || ':completed'
      )
      on conflict (event_key) where event_key is not null do nothing;
    end if;
  end loop;
end;
$$;

-- Members read their own row; only server code writes it.
drop policy if exists "own gamification" on public.gamification;
drop policy if exists "gamification_own_read" on public.gamification;
create policy "gamification_own_read"
  on public.gamification for select
  using (auth.uid() = user_id);

revoke insert, update, delete on public.gamification from anon, authenticated;

-- Rebuild every row from its source records.
do $$
declare
  v_user_id uuid;
begin
  for v_user_id in
    select user_id from public.gamification
    union
    select user_id from public.workout_sessions
  loop
    perform public.sync_gamification_for_user(v_user_id);
  end loop;
end;
$$;

-- ── 6. Schedules ────────────────────────────────────────────
-- Needs pg_cron (Supabase: Database → Extensions). If it is unavailable the
-- migration still succeeds; schedule the two functions another way.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule(
    'wefit-expire-subscriptions', '*/15 * * * *',
    'select public.expire_lapsed_subscriptions()'
  );
  perform cron.schedule(
    'wefit-cleanup-checkouts', '17 * * * *',
    'select public.cleanup_abandoned_checkouts()'
  );
exception when others then
  raise notice 'pg_cron schedules were not created (%). Run expire_lapsed_subscriptions() and cleanup_abandoned_checkouts() on a schedule manually.', sqlerrm;
end;
$$;
