-- Refund payments that can no longer be fulfilled
--
-- A checkout hold lasts 30 minutes (migration 027). A payment that lands after
-- the hold lapsed can find the last item sold or the trainer slot taken, and a
-- member can pay twice for one slot from two of their own checkouts. Fulfilment
-- now re-checks stock and the slot under a lock. When the payment cannot be
-- honoured the record is cancelled and flagged; the paystack-verify and
-- paystack-webhook Edge Functions then refund the charge.

alter table public.orders
  add column if not exists refund_requested_at timestamptz,
  add column if not exists refunded_at timestamptz;

alter table public.bookings
  add column if not exists refund_requested_at timestamptz,
  add column if not exists refunded_at timestamptz;

alter table public.influencer_partnerships
  add column if not exists refund_requested_at timestamptz,
  add column if not exists refunded_at timestamptz;

-- A paid partnership the influencer declines is owed back to the brand. The
-- process-refunds Edge Function sends every refund that is flagged here.
create or replace function public.partnership_refund_on_decline()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'declined' and old.status = 'paid' and new.refund_requested_at is null then
    new.refund_requested_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists partnership_refund_on_decline on public.influencer_partnerships;
create trigger partnership_refund_on_decline
  before update of status on public.influencer_partnerships
  for each row execute function public.partnership_refund_on_decline();

-- Result keys:
--   kind      the marketplace kind
--   refund    true while a refund is owed and not yet recorded as sent
--   refunded  true once the refund was recorded
create or replace function public.fulfill_marketplace_payment(
  p_kind text,
  p_reference text,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id         uuid;
  v_status     text;
  v_items      jsonb;
  v_trainer    uuid;
  v_scheduled  timestamptz;
  v_gym        uuid;
  v_start      timestamptz;
  v_requested  timestamptz;
  v_refunded   timestamptz;
begin
  if auth.role() <> 'service_role' then
    raise exception using errcode = '42501', message = 'service role required';
  end if;

  if nullif(btrim(p_reference), '') is null or p_user_id is null then
    raise exception using errcode = '22023', message = 'reference and user are required';
  end if;

  if p_kind = 'meal_order' then
    select id, status, items into v_id, v_status, v_items
      from public.orders
     where paystack_reference = p_reference and user_id = p_user_id
     for update;

    if found and v_status = 'pending' then
      -- Same lock order as create_meal_order, so the two cannot deadlock.
      perform 1
         from public.vendor_menu_items mi
        where mi.id in (
          select nullif(e->>'menu_item_id', '')::uuid
            from jsonb_array_elements(coalesce(v_items, '[]'::jsonb)) e
        )
        order by mi.id
          for update;

      if exists (
        select 1
          from (
            select nullif(e->>'menu_item_id', '')::uuid as id,
                   sum(coalesce((e->>'qty')::integer, 1))::integer as qty
              from jsonb_array_elements(coalesce(v_items, '[]'::jsonb)) e
             group by 1
          ) req
          join public.vendor_menu_items mi on mi.id = req.id
         where mi.quantity is not null and mi.quantity < req.qty
      ) then
        update public.orders
           set status = 'cancelled', refund_requested_at = now(), updated_at = now()
         where id = v_id;
      else
        update public.orders
           set status = 'confirmed', updated_at = now()
         where id = v_id;

        update public.vendor_menu_items mi
           set quantity = greatest(0, mi.quantity - coalesce((elem->>'qty')::int, 1))
          from jsonb_array_elements(coalesce(v_items, '[]'::jsonb)) elem
         where mi.id = nullif(elem->>'menu_item_id', '')::uuid
           and mi.quantity is not null;
      end if;
    end if;

    select refund_requested_at, refunded_at into v_requested, v_refunded
      from public.orders where id = v_id;

  elsif p_kind = 'trainer_booking' then
    select id, status, trainer_id, scheduled_at
      into v_id, v_status, v_trainer, v_scheduled
      from public.bookings
     where paystack_reference = p_reference and user_id = p_user_id
     for update;

    if found and v_status = 'pending' then
      -- Same lock as create_trainer_booking: one decision per trainer at a time.
      perform pg_advisory_xact_lock(hashtext('wefit_trainer:' || v_trainer::text));

      if exists (
        select 1 from public.bookings b
         where b.trainer_id = v_trainer
           and b.id <> v_id
           and b.status = 'confirmed'
           and b.scheduled_at > v_scheduled - interval '60 minutes'
           and b.scheduled_at < v_scheduled + interval '60 minutes'
      ) then
        update public.bookings
           set status = 'cancelled', refund_requested_at = now(), updated_at = now()
         where id = v_id;
      else
        update public.bookings
           set status = 'confirmed', updated_at = now()
         where id = v_id;
      end if;
    end if;

    select refund_requested_at, refunded_at into v_requested, v_refunded
      from public.bookings where id = v_id;

  elsif p_kind = 'gym_membership' then
    select id, status, gym_id into v_id, v_status, v_gym
      from public.gym_memberships
     where paystack_reference = p_reference and user_id = p_user_id
     for update;

    if found and v_status = 'pending' then
      -- A second payment for a gym the member already belongs to is never
      -- lost: the new period starts when the current one ends.
      select greatest(now(), coalesce(max(m.ends_at), now()))
        into v_start
        from public.gym_memberships m
       where m.user_id = p_user_id
         and m.gym_id = v_gym
         and m.id <> v_id
         and m.status = 'active'
         and m.ends_at > now();

      update public.gym_memberships
         set status = 'active',
             starts_at = v_start,
             ends_at = v_start + (months || ' months')::interval,
             updated_at = now()
       where id = v_id;
    end if;

  elsif p_kind = 'partnership' then
    select id, status, refund_requested_at into v_id, v_status, v_requested
      from public.influencer_partnerships
     where paystack_reference = p_reference and brand_user_id = p_user_id
     for update;

    if found and v_status = 'pending' then
      update public.influencer_partnerships
         set status = 'paid', updated_at = now()
       where id = v_id;
    elsif found and v_status = 'cancelled' and v_requested is null then
      -- The brand cancelled the request, then its payment landed anyway.
      update public.influencer_partnerships
         set refund_requested_at = now(), updated_at = now()
       where id = v_id;
    end if;

    select refund_requested_at, refunded_at into v_requested, v_refunded
      from public.influencer_partnerships where id = v_id;

  else
    raise exception using errcode = '22023', message = format('Unknown marketplace kind %s', p_kind);
  end if;

  if v_id is null then
    raise exception using
      errcode = 'P0002',
      message = format('No %s record matches payment reference', p_kind);
  end if;

  return jsonb_build_object(
    'kind', p_kind,
    'refund', v_requested is not null and v_refunded is null,
    'refunded', v_refunded is not null
  );
end;
$$;

revoke execute on function public.fulfill_marketplace_payment(text, text, uuid) from public, anon, authenticated;
grant execute on function public.fulfill_marketplace_payment(text, text, uuid) to service_role;
