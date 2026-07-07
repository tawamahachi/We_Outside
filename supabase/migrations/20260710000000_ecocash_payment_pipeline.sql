-- EcoCash SMS → auto-subscription pipeline, part 1 of N: schema + grant path.
--
-- The source of truth for a payment is the EcoCash confirmation SMS received on
-- the merchant phone (forwarded to the sms-ingest edge function), never a user
-- screenshot. This migration adds the three event tables and the shared
-- subscription-grant function used by both the automatic matcher (next
-- migration) and the existing manual admin approval path.
--
-- Design notes:
--  * payments_received is event-source agnostic: a future Paynow webhook just
--    inserts rows with source = 'paynow'; nothing downstream changes.
--  * UNIQUE (source, external_ref) is the replay/dedupe guard for forwarder
--    retries. NULL refs (parse failures) never conflict.
--  * grant_subscription STACKS renewals (GREATEST(now, period_end) + period),
--    unlike admin_set_user_subscription which replaces. Every grant appends an
--    entry to user_subscriptions.metadata->'grants' — that is the audit trail
--    from any subscription back to a raw SMS / submission / admin action.

-- ─── 1. payments_received — every parsed (or unparseable) incoming payment ───
CREATE TABLE IF NOT EXISTS public.payments_received (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source       text NOT NULL DEFAULT 'ecocash_sms',
  raw_sms      text,
  sender_phone text,                      -- normalized +2637XXXXXXXX, if parseable
  amount       numeric(10,2),
  currency     text NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD','ZiG')),
  external_ref text,                      -- EcoCash transaction ref (dedupe key)
  received_at  timestamptz NOT NULL DEFAULT now(),
  parsed_ok    boolean NOT NULL DEFAULT false,
  consumed     boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_received_source_ref_key UNIQUE (source, external_ref)
);

CREATE INDEX IF NOT EXISTS idx_payments_received_match
  ON public.payments_received (sender_phone, amount, received_at DESC);

-- ─── 2. pending_payments — a user's declared intent to pay ───────────────────
CREATE TABLE IF NOT EXISTS public.pending_payments (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tier               text NOT NULL CHECK (tier IN ('weekly_pass','vibe_pass')),
  billing_cycle      text NOT NULL CHECK (billing_cycle IN ('weekly','monthly','annual')),
  expected_amount    numeric(10,2) NOT NULL,
  currency           text NOT NULL DEFAULT 'USD',
  payer_phone        text NOT NULL,       -- normalized +2637XXXXXXXX
  status             text NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending','matched','expired','cancelled')),
  expires_at         timestamptz NOT NULL,
  matched_payment_id uuid REFERENCES public.payments_received(id),
  created_at         timestamptz NOT NULL DEFAULT now()
);

-- One live payment intent per user; create_pending_payment cancels the old one.
CREATE UNIQUE INDEX IF NOT EXISTS idx_pending_payments_one_live
  ON public.pending_payments (user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_pending_payments_match
  ON public.pending_payments (payer_phone, expected_amount) WHERE status = 'pending';

-- ─── 3. payment_exceptions — anything a human must look at ───────────────────
CREATE TABLE IF NOT EXISTS public.payment_exceptions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id    uuid REFERENCES public.payments_received(id),
  pending_id    uuid REFERENCES public.pending_payments(id),
  submission_id uuid REFERENCES public.payment_submissions(id),
  reason        text NOT NULL CHECK (reason IN
                  ('no_match','amount_mismatch','phone_mismatch','duplicate_ref',
                   'expired_window','parse_failed','screenshot_unverified')),
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open','approved','rejected')),
  detail        jsonb NOT NULL DEFAULT '{}',
  notified_at   timestamptz,
  resolved_by   text,
  resolved_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_exceptions_open
  ON public.payment_exceptions (created_at DESC) WHERE status = 'open';

-- ─── 4. RLS ───────────────────────────────────────────────────────────────────
ALTER TABLE public.payments_received  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_payments   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_exceptions ENABLE ROW LEVEL SECURITY;

-- Users may watch their own pending payment (the app polls its status).
-- All writes go through SECURITY DEFINER RPCs / the service role.
DROP POLICY IF EXISTS "Users read own pending payments" ON public.pending_payments;
CREATE POLICY "Users read own pending payments"
  ON public.pending_payments FOR SELECT
  USING (auth.uid() = user_id);

-- Admin read-only visibility (mirrors 20260628010000 admin read policies).
DROP POLICY IF EXISTS "Admins read all payments received" ON public.payments_received;
CREATE POLICY "Admins read all payments received"
  ON public.payments_received FOR SELECT
  USING (public.is_app_admin());

DROP POLICY IF EXISTS "Admins read all pending payments" ON public.pending_payments;
CREATE POLICY "Admins read all pending payments"
  ON public.pending_payments FOR SELECT
  USING (public.is_app_admin());

DROP POLICY IF EXISTS "Admins read all payment exceptions" ON public.payment_exceptions;
CREATE POLICY "Admins read all payment exceptions"
  ON public.payment_exceptions FOR SELECT
  USING (public.is_app_admin());

-- ─── 5. Phone normalization (07XX / 2637XX / +2637XX → +2637XX) ──────────────
CREATE OR REPLACE FUNCTION public.normalize_zw_phone(p_raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN r ~ '^\+2637\d{8}$' THEN r
    WHEN r ~ '^2637\d{8}$'   THEN '+' || r
    WHEN r ~ '^07\d{8}$'     THEN '+263' || substr(r, 2)
    ELSE NULL
  END
  FROM (SELECT regexp_replace(coalesce(p_raw, ''), '[^0-9+]', '', 'g') AS r) t;
$$;

-- ─── 6. create_pending_payment — the only way a client creates intent ────────
-- Amount is computed SERVER-side from tier + cycle (never trusted from the
-- client); prices must mirror lib/subscription-tiers.ts.
CREATE OR REPLACE FUNCTION public.create_pending_payment(
  p_tier          text,
  p_billing_cycle text,
  p_payer_phone   text
)
RETURNS public.pending_payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_phone  text;
  v_amount numeric(10,2);
  v_row    public.pending_payments;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required.';
  END IF;

  v_phone := public.normalize_zw_phone(p_payer_phone);
  IF v_phone IS NULL THEN
    RAISE EXCEPTION 'Invalid Zimbabwean mobile number.';
  END IF;

  v_amount := CASE
    WHEN p_tier = 'weekly_pass' AND p_billing_cycle = 'weekly'  THEN 0.99
    WHEN p_tier = 'vibe_pass'   AND p_billing_cycle = 'monthly' THEN 2.99
    WHEN p_tier = 'vibe_pass'   AND p_billing_cycle = 'annual'  THEN 24.99
    ELSE NULL
  END;
  IF v_amount IS NULL THEN
    RAISE EXCEPTION 'Invalid tier/billing cycle combination: % / %', p_tier, p_billing_cycle;
  END IF;

  -- Replace any previous live intent (partial unique index allows only one).
  UPDATE public.pending_payments
    SET status = 'cancelled'
    WHERE user_id = v_uid AND status = 'pending';

  INSERT INTO public.pending_payments
    (user_id, tier, billing_cycle, expected_amount, payer_phone, expires_at)
  VALUES
    (v_uid, p_tier, p_billing_cycle, v_amount, v_phone, now() + interval '45 minutes')
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_pending_payment(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_pending_payment(text, text, text)
  TO authenticated, service_role;

-- ─── 7. grant_subscription — shared, STACKING grant used by every pipeline ───
-- p_source lands in metadata->'grants' and is the audit trail, e.g.
--   {"kind":"sms","payment_id":"..."} | {"kind":"payment_submission","id":"..."}
CREATE OR REPLACE FUNCTION public.grant_subscription(
  p_user_id       uuid,
  p_tier          text,
  p_billing_cycle text,
  p_period_days   int,
  p_source        jsonb DEFAULT '{}'
)
RETURNS public.user_subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row   public.user_subscriptions;
  v_grant jsonb;
BEGIN
  IF p_tier NOT IN ('explorer','weekly_pass','vibe_pass') THEN
    RAISE EXCEPTION 'Invalid tier: %', p_tier;
  END IF;
  IF p_billing_cycle NOT IN ('weekly','monthly','annual') THEN
    RAISE EXCEPTION 'Invalid billing cycle: %', p_billing_cycle;
  END IF;

  v_grant := coalesce(p_source, '{}'::jsonb)
             || jsonb_build_object('granted_at', now(), 'period_days', p_period_days);

  -- Same tier+cycle already active → stack: extend from whichever is later,
  -- now() or the current period end (renewing early must not lose paid time).
  UPDATE public.user_subscriptions
    SET current_period_end = GREATEST(now(), current_period_end)
                             + make_interval(days => GREATEST(p_period_days, 1)),
        status     = 'active',
        metadata   = jsonb_set(coalesce(metadata, '{}'::jsonb), '{grants}',
                       coalesce(metadata->'grants', '[]'::jsonb) || v_grant),
        updated_at = now()
    WHERE user_id = p_user_id
      AND status IN ('active','trialing')
      AND tier = p_tier
      AND billing_cycle = p_billing_cycle
    RETURNING * INTO v_row;
  IF FOUND THEN
    RETURN v_row;
  END IF;

  -- Different tier/cycle or no active row → replace. Remaining time on the old
  -- tier is discarded (simplest; the old grant history stays on the old row).
  UPDATE public.user_subscriptions
    SET status = 'cancelled', cancelled_at = now(), updated_at = now()
    WHERE user_id = p_user_id AND status IN ('active','trialing');

  INSERT INTO public.user_subscriptions
    (user_id, tier, status, billing_cycle, started_at, current_period_end, metadata, updated_at)
  VALUES
    (p_user_id, p_tier, 'active', p_billing_cycle, now(),
     now() + make_interval(days => GREATEST(p_period_days, 1)),
     jsonb_build_object('grants', jsonb_build_array(v_grant)), now())
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- Internal only: callers are the matcher trigger, resolve-exception RPC and
-- admin_review_payment (all run as definer/service role) — never the client.
REVOKE EXECUTE ON FUNCTION public.grant_subscription(uuid, text, text, int, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.grant_subscription(uuid, text, text, int, jsonb)
  TO service_role;

-- ─── 8. Manual approval path now stacks too ──────────────────────────────────
-- Same body as 20260628010000 except the approval branch delegates to
-- grant_subscription (audit-tracked, stacking) instead of admin_set_user_subscription.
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
    PERFORM public.grant_subscription(
      v_sub.user_id, v_sub.tier, v_sub.billing_cycle, v_days,
      jsonb_build_object(
        'kind', 'payment_submission',
        'id', v_sub.id,
        'reviewed_by', COALESCE(auth.uid()::text, 'admin')));
  END IF;

  RETURN v_sub;
END;
$$;
