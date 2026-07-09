-- Admin Users screen only showed accounts with a user_subscriptions or
-- payment_submissions row, so a registered auth.users account with neither
-- (e.g. signed up, never onboarded into a plan) was invisible in the list even
-- though it counted toward the dashboard's "Registered users" (auth.users)
-- total — the two screens disagreed on how many users exist.
--
-- Fix: one SECURITY DEFINER RPC that starts from auth.users (the source of
-- truth) and left-joins subscription/usage/payment data, so every registered
-- user shows up regardless of billing activity.

CREATE OR REPLACE FUNCTION public.admin_list_users()
RETURNS TABLE (
  user_id             uuid,
  email               text,
  tier                text,
  status              text,
  billing_cycle       text,
  current_period_end  timestamptz,
  plan_count          integer,
  payment_count       integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  RETURN QUERY
  SELECT
    u.id,
    u.email::text,
    COALESCE(s.tier, 'explorer'),
    COALESCE(s.status, 'inactive'),
    s.billing_cycle,
    s.current_period_end,
    COALESCE(pu.plan_count, 0)::int,
    COALESCE(pc.payment_count, 0)::int
  FROM auth.users u
  LEFT JOIN LATERAL (
    SELECT us.tier, us.status, us.billing_cycle, us.current_period_end
    FROM public.user_subscriptions us
    WHERE us.user_id = u.id
    ORDER BY (us.status IN ('active','trialing')) DESC, us.current_period_end DESC NULLS LAST
    LIMIT 1
  ) s ON true
  LEFT JOIN (
    SELECT pu.user_id, SUM(pu.plan_count)::int AS plan_count
    FROM public.ai_plan_usage pu
    WHERE pu.month_key LIKE to_char(now(), 'YYYY-MM') || '%'
    GROUP BY pu.user_id
  ) pu ON pu.user_id = u.id
  LEFT JOIN (
    SELECT ps.user_id, COUNT(*) AS payment_count
    FROM public.payment_submissions ps
    WHERE ps.user_id IS NOT NULL
    GROUP BY ps.user_id
  ) pc ON pc.user_id = u.id
  ORDER BY s.current_period_end DESC NULLS LAST, u.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_list_users() TO authenticated, service_role;
