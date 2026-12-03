-- Security fixes
--   * profiles.role: a member can no longer grant themselves the admin role
--   * upsert_subscription: one Paystack reference grants one subscription period
--   * fulfill_marketplace_payment: only a pending record is fulfilled, so a
--     replayed webhook / verify call can never rewind a later status

-- ── 1. Protect profiles.role ────────────────────────────────
-- "update own profile" lets a member edit their own row, and the role picker
-- writes role from the browser. Business roles stay self-service; 'admin' may
-- only be granted by an existing admin, the service role, or direct SQL.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.role is distinct from 'admin' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.role = 'admin' then
      return new;  -- already an admin; nothing is being granted
    end if;
  end if;

  -- auth.uid() is null for the service role and for direct SQL (seed scripts,
  -- the dashboard SQL editor); only signed-in API callers are restricted.
  if auth.uid() is not null
     and coalesce(auth.role(), '') <> 'service_role'
     and not public.is_admin() then
    raise exception using
      errcode = '42501',
      message = 'the admin role can only be granted by an administrator';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_role on public.profiles;
create trigger trg_protect_profile_role
before insert or update of role on public.profiles
for each row execute function public.protect_profile_role();

-- ── 2. Replay-safe subscriptions ────────────────────────────
create index if not exists subscriptions_paystack_reference_idx
  on public.subscriptions (paystack_reference)
  where paystack_reference is not null and paystack_reference <> '';

create index if not exists subscriptions_customer_code_idx
  on public.subscriptions (paystack_customer_code)
  where paystack_customer_code is not null;

create or replace function public.upsert_subscription(
  p_user_id                    uuid,
  p_plan                       text,
  p_paystack_reference         text,
  p_paystack_customer_code     text default null,
  p_paystack_subscription_code text default null,
  p_amount_naira               integer default null,
  p_ends_at                    timestamptz default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if nullif(btrim(coalesce(p_paystack_reference, '')), '') is not null then
    -- Serialize the webhook and the client's verify call for the same charge.
    perform pg_advisory_xact_lock(hashtext('wefit_sub:' || p_paystack_reference));

    if exists (
      select 1 from public.subscriptions
       where paystack_reference = p_paystack_reference
    ) then
      -- This charge was already applied. Never extend the period again; only
      -- backfill Paystack identifiers the first caller did not have.
      update public.subscriptions
         set paystack_customer_code     = coalesce(paystack_customer_code, p_paystack_customer_code),
             paystack_subscription_code = coalesce(paystack_subscription_code, p_paystack_subscription_code),
             updated_at = now()
       where paystack_reference = p_paystack_reference
         and (
           (paystack_customer_code is null and p_paystack_customer_code is not null)
           or (paystack_subscription_code is null and p_paystack_subscription_code is not null)
         );
      return;
    end if;
  end if;

  update public.subscriptions
     set status = 'cancelled', updated_at = now()
   where user_id = p_user_id and status = 'active';

  insert into public.subscriptions
    (user_id, plan, status, paystack_reference, paystack_customer_code,
     paystack_subscription_code, amount_naira, starts_at, ends_at)
  values
    (p_user_id, p_plan, 'active', p_paystack_reference, p_paystack_customer_code,
     p_paystack_subscription_code, p_amount_naira, now(), p_ends_at);

  update public.profiles set plan = p_plan where id = p_user_id;
end;
$$;

revoke execute on function public.upsert_subscription(
  uuid, text, text, text, text, integer, timestamptz
) from public, anon, authenticated;
grant execute on function public.upsert_subscription(
  uuid, text, text, text, text, integer, timestamptz
) to service_role;

-- ── 3. Fulfil only pending marketplace records ──────────────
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
  v_status text;
  v_items  jsonb;
begin
  if auth.role() <> 'service_role' then
    raise exception using errcode = '42501', message = 'service role required';
  end if;

  if nullif(btrim(p_reference), '') is null or p_user_id is null then
    raise exception using errcode = '22023', message = 'reference and user are required';
  end if;

  if p_kind = 'meal_order' then
    select status, items into v_status, v_items
      from public.orders
     where paystack_reference = p_reference and user_id = p_user_id
     for update;

    if found and v_status = 'pending' then
      update public.orders
         set status = 'confirmed', updated_at = now()
       where paystack_reference = p_reference and user_id = p_user_id;

      update public.vendor_menu_items mi
         set quantity = greatest(0, mi.quantity - coalesce((elem->>'qty')::int, 1))
        from jsonb_array_elements(coalesce(v_items, '[]'::jsonb)) elem
       where mi.id = nullif(elem->>'menu_item_id', '')::uuid
         and mi.quantity is not null;
    end if;

  elsif p_kind = 'trainer_booking' then
    select status into v_status
      from public.bookings
     where paystack_reference = p_reference and user_id = p_user_id
     for update;

    if found and v_status = 'pending' then
      update public.bookings
         set status = 'confirmed', updated_at = now()
       where paystack_reference = p_reference and user_id = p_user_id;
    end if;

  elsif p_kind = 'gym_membership' then
    select status into v_status
      from public.gym_memberships
     where paystack_reference = p_reference and user_id = p_user_id
     for update;

    if found and v_status = 'pending' then
      update public.gym_memberships
         set status = 'active',
             starts_at = now(),
             ends_at = now() + (months || ' months')::interval,
             updated_at = now()
       where paystack_reference = p_reference and user_id = p_user_id;
    end if;

  elsif p_kind = 'partnership' then
    select status into v_status
      from public.influencer_partnerships
     where paystack_reference = p_reference and brand_user_id = p_user_id
     for update;

    if found and v_status = 'pending' then
      update public.influencer_partnerships
         set status = 'paid', updated_at = now()
       where paystack_reference = p_reference and brand_user_id = p_user_id;
    end if;

  else
    raise exception using errcode = '22023', message = format('Unknown marketplace kind %s', p_kind);
  end if;

  -- v_status stays null only when no row matched the reference.
  if v_status is null then
    raise exception using
      errcode = 'P0002',
      message = format('No %s record matches payment reference', p_kind);
  end if;

  return jsonb_build_object('kind', p_kind);
end;
$$;

revoke execute on function public.fulfill_marketplace_payment(text, text, uuid) from public, anon, authenticated;
grant execute on function public.fulfill_marketplace_payment(text, text, uuid) to service_role;
