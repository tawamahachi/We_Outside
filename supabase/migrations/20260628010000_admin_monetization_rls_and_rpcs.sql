-- Admin access + server-side activation for the manual-payment monetization flow.
--
-- BUG THIS FIXES: the admin screens (app/admin/payments.tsx, app/admin/users.tsx)
-- run on the anon client with the admin's JWT, but there were NO RLS policies
-- letting an admin read other users' payment_submissions, and NO insert/update
-- policy on user_subscriptions at all. So:
--   * the payments/users lists came back empty (admin only saw their own rows)
--   * "Approve & Activate" silently no-opped (RLS-blocked write, error swallowed)
--
-- APPROACH: admins get READ on the monetization tables; every WRITE that
-- activates a subscription goes through a SECURITY DEFINER RPC that verifies
-- is_app_admin(), so the client never writes user_subscriptions directly (least
-- privilege) and the "one active subscription per user" index is respected.

-- ─── 1. Admin read policies (additive — user "own row" policies still apply) ──
DROP POLICY IF EXISTS "Admins read all payment submissions" ON public.payment_submissions;
CREATE POLICY "Admins read all payment submissions"
  ON public.payment_submissions FOR SELECT
  USING (public.is_app_admin());

DROP POLICY IF EXISTS "Admins read all subscriptions" ON public.user_subscriptions;
CREATE POLICY "Admins read all subscriptions"
  ON public.user_subscriptions FOR SELECT
  USING (public.is_app_admin());

DROP POLICY IF EXISTS "Admins read all ai usage" ON public.ai_plan_usage;
CREATE POLICY "Admins read all ai usage"
  ON public.ai_plan_usage FOR SELECT
  USING (public.is_app_admin());

-- ─── 2. Activate / replace a user's subscription (admin only) ────────────────
CREATE OR REPLACE FUNCTION public.admin_set_user_subscription(
  p_user_id uuid,
  p_tier text,
  p_billing_cycle text DEFAULT 'monthly',
  p_period_days int DEFAULT 30
)
RETURNS public.user_subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row   public.user_subscriptions;
  v_cycle text;
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  IF p_tier NOT IN ('explorer','weekly_pass','vibe_pass') THEN
    RAISE EXCEPTION 'Invalid tier: %', p_tier;
  END IF;

  v_cycle := CASE WHEN p_billing_cycle IN ('weekly','monthly','annual')
                  THEN p_billing_cycle ELSE 'monthly' END;

  -- Retire any existing active/trialing subscription so the partial unique
  -- index (one active per user) is never violated by the insert below.
  UPDATE public.user_subscriptions
    SET status = 'cancelled', cancelled_at = now(), updated_at = now()
    WHERE user_id = p_user_id AND status IN ('active','trialing');

  INSERT INTO public.user_subscriptions
    (user_id, tier, status, billing_cycle, started_at, current_period_end, updated_at)
  VALUES
    (p_user_id, p_tier, 'active', v_cycle, now(),
     now() + make_interval(days => GREATEST(p_period_days, 1)), now())
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_user_subscription(uuid, text, text, int)
  TO authenticated, service_role;

-- ─── 3. Review a payment submission, activating on approval (admin only) ─────
CREATE OR REPLACE FUNCTION public.admin_review_payment(
  p_submission_id uuid,
  p_decision text,            -- 'approved' | 'rejected'
  p_note text DEFAULT NULL
)
RETURNS public.payment_submissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub  public.payment_submissions;
  v_days int;
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;
  IF p_decision NOT IN ('approved','rejected') THEN
    RAISE EXCEPTION 'Invalid decision: %', p_decision;
  END IF;

  UPDATE public.payment_submissions
    SET status      = p_decision,
        admin_note  = p_note,
        reviewed_at = now(),
        reviewed_by = COALESCE(auth.uid()::text, 'admin')
    WHERE id = p_submission_id
    RETURNING * INTO v_sub;

  IF v_sub.id IS NULL THEN
    RAISE EXCEPTION 'Submission not found.';
  END IF;

  IF p_decision = 'approved' AND v_sub.user_id IS NOT NULL THEN
    v_days := CASE v_sub.billing_cycle
                WHEN 'annual' THEN 365
                WHEN 'weekly' THEN 7
                ELSE 30
              END;
    PERFORM public.admin_set_user_subscription(
      v_sub.user_id, v_sub.tier, v_sub.billing_cycle, v_days);
  END IF;

  RETURN v_sub;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_review_payment(uuid, text, text)
  TO authenticated, service_role;
