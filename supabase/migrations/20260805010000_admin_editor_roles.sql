-- Gives app_admins.role teeth. Until now 'admin' and 'editor' differed only on
-- the Team screen's badge: every policy and RPC gated on is_app_admin(), which
-- is membership, not role.
--
--   admin  — everything, including the surfaces that hand out power or expose
--            personal data: the admin roster, the user list, payments /
--            subscriptions, and venue-claim approval (an approved claim gives
--            an outsider write access to a venue via owns_venue()).
--   editor — content only: venues, menus, locations, hours, popular times,
--            photos, tags, submissions, promo moderation, and the dashboard.
--
-- is_app_admin() keeps its current meaning ("may use the portal at all") — ~20
-- RLS policies across the schema depend on it and editors need every one of
-- them. The admin-only surfaces move to is_full_admin() below.

create or replace function public.is_full_admin(check_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.app_admins
    where user_id = coalesce(check_user_id, auth.uid())
      and role = 'admin'
  );
$$;

grant execute on function public.is_full_admin(uuid) to anon, authenticated, service_role;

-- ─── Venue claims (20260804000000) ───────────────────────────────────────────
-- Approving a claim is a privilege grant, not content editing.
drop policy if exists "Admins manage venue owners" on public.venue_owners;
create policy "Admins manage venue owners"
  on public.venue_owners for all
  using (public.is_full_admin())
  with check (public.is_full_admin());

-- ─── Payments / subscriptions (20260628010000, 20260628030000, 20260710000000)
-- Money and payer PII. Dormant since the free pivot, but still deployed.
drop policy if exists "Admins read all payment submissions" on public.payment_submissions;
create policy "Admins read all payment submissions"
  on public.payment_submissions for select
  using (public.is_full_admin());

drop policy if exists "Admins read all subscriptions" on public.user_subscriptions;
create policy "Admins read all subscriptions"
  on public.user_subscriptions for select
  using (public.is_full_admin());

drop policy if exists "Admins read all payments received" on public.payments_received;
create policy "Admins read all payments received"
  on public.payments_received for select
  using (public.is_full_admin());

drop policy if exists "Admins read all pending payments" on public.pending_payments;
create policy "Admins read all pending payments"
  on public.pending_payments for select
  using (public.is_full_admin());

drop policy if exists "Admins read all payment exceptions" on public.payment_exceptions;
create policy "Admins read all payment exceptions"
  on public.payment_exceptions for select
  using (public.is_full_admin());

drop policy if exists "Admins read payment proofs" on storage.objects;
create policy "Admins read payment proofs"
  on storage.objects for select
  using (bucket_id = 'payment-proofs' and public.is_full_admin());

-- ai_plan_usage stays on is_app_admin(): it feeds the dashboard both roles land on.

-- ─── RPCs ────────────────────────────────────────────────────────────────────
-- Bodies below are unchanged from their defining migrations except for the
-- guard (is_app_admin -> is_full_admin); plpgsql has no way to re-guard a
-- function without redeclaring it.

-- 20260805000000_admin_otp_auth.sql
drop function if exists public.list_app_admins();

create function public.list_app_admins()
returns table (
  user_id uuid,
  email text,
  role text,
  created_at timestamptz,
  invited_at timestamptz,
  invited_by_email text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_full_admin() then
    raise exception 'Admin privileges required.';
  end if;

  return query
  select
    aa.user_id,
    au.email::text,
    aa.role,
    aa.created_at,
    aa.invited_at,
    invited.email::text as invited_by_email
  from public.app_admins aa
  join auth.users au on au.id = aa.user_id
  left join auth.users invited on invited.id = aa.invited_by
  order by aa.created_at asc;
end;
$$;

grant execute on function public.list_app_admins() to authenticated, service_role;

-- 20260701010000_admin_password_auth.sql
create or replace function public.admin_remove_admin(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_full_admin() then
    raise exception 'Admin privileges required.';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'You cannot remove your own admin access.';
  end if;

  delete from public.app_admins where user_id = p_user_id;
  return found;
end;
$$;

grant execute on function public.admin_remove_admin(uuid) to authenticated, service_role;

-- 20260715000000_admin_list_all_users.sql — every registered user's email.
create or replace function public.admin_list_users()
returns table (
  user_id             uuid,
  email               text,
  tier                text,
  status              text,
  billing_cycle       text,
  current_period_end  timestamptz,
  plan_count          integer,
  payment_count       integer
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_full_admin() then
    raise exception 'Admin privileges required.';
  end if;

  return query
  select
    u.id,
    u.email::text,
    coalesce(s.tier, 'explorer'),
    coalesce(s.status, 'inactive'),
    s.billing_cycle,
    s.current_period_end,
    coalesce(pu.plan_count, 0)::int,
    coalesce(pc.payment_count, 0)::int
  from auth.users u
  left join lateral (
    select us.tier, us.status, us.billing_cycle, us.current_period_end
    from public.user_subscriptions us
    where us.user_id = u.id
    order by (us.status in ('active','trialing')) desc, us.current_period_end desc nulls last
    limit 1
  ) s on true
  left join (
    select pu.user_id, sum(pu.plan_count)::int as plan_count
    from public.ai_plan_usage pu
    where pu.month_key like to_char(now(), 'YYYY-MM') || '%'
    group by pu.user_id
  ) pu on pu.user_id = u.id
  left join (
    select ps.user_id, count(*) as payment_count
    from public.payment_submissions ps
    where ps.user_id is not null
    group by ps.user_id
  ) pc on pc.user_id = u.id
  order by s.current_period_end desc nulls last, u.created_at desc;
end;
$$;

grant execute on function public.admin_list_users() to authenticated, service_role;

-- 20260628010000_admin_monetization_rls_and_rpcs.sql
create or replace function public.admin_set_user_subscription(
  p_user_id uuid,
  p_tier text,
  p_billing_cycle text default 'monthly',
  p_period_days int default 30
)
returns public.user_subscriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row   public.user_subscriptions;
  v_cycle text;
begin
  if not public.is_full_admin() then
    raise exception 'Admin privileges required.';
  end if;

  if p_tier not in ('explorer','weekly_pass','vibe_pass') then
    raise exception 'Invalid tier: %', p_tier;
  end if;

  v_cycle := case when p_billing_cycle in ('weekly','monthly','annual')
                  then p_billing_cycle else 'monthly' end;

  -- Retire any existing active/trialing subscription so the partial unique
  -- index (one active per user) is never violated by the insert below.
  update public.user_subscriptions
    set status = 'cancelled', cancelled_at = now(), updated_at = now()
    where user_id = p_user_id and status in ('active','trialing');

  insert into public.user_subscriptions
    (user_id, tier, status, billing_cycle, started_at, current_period_end, updated_at)
  values
    (p_user_id, p_tier, 'active', v_cycle, now(),
     now() + make_interval(days => greatest(p_period_days, 1)), now())
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.admin_set_user_subscription(uuid, text, text, int)
  to authenticated, service_role;

create or replace function public.admin_review_payment(
  p_submission_id uuid,
  p_decision text,            -- 'approved' | 'rejected'
  p_note text default null
)
returns public.payment_submissions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub  public.payment_submissions;
  v_days int;
begin
  if not public.is_full_admin() then
    raise exception 'Admin privileges required.';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'Invalid decision: %', p_decision;
  end if;

  update public.payment_submissions
    set status      = p_decision,
        admin_note  = p_note,
        reviewed_at = now(),
        reviewed_by = coalesce(auth.uid()::text, 'admin')
    where id = p_submission_id
    returning * into v_sub;

  if v_sub.id is null then
    raise exception 'Submission not found.';
  end if;

  if p_decision = 'approved' and v_sub.user_id is not null then
    v_days := case v_sub.billing_cycle
                when 'annual' then 365
                when 'weekly' then 7
                else 30
              end;
    perform public.admin_set_user_subscription(
      v_sub.user_id, v_sub.tier, v_sub.billing_cycle, v_days);
  end if;

  return v_sub;
end;
$$;

grant execute on function public.admin_review_payment(uuid, text, text)
  to authenticated, service_role;
