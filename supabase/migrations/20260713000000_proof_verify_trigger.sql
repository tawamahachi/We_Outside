-- EcoCash pipeline: screenshot-fallback auto-verification.
--
-- Every new pending payment_submissions row (screenshot proof upload) fires a
-- pg_net POST to the verify-proof edge function, which OCRs the screenshot and
-- cross-checks it against payments_received. The grant itself happens here, in
-- approve_submission_with_payment — atomic, and it re-derives the price
-- server-side (submission.amount_usd is client-written and untrusted).
--
-- ONE-TIME VAULT SETUP (SQL editor, not committed):
--   select vault.create_secret(
--     'https://<project-ref>.supabase.co/functions/v1/verify-proof',
--     'proof_fn_url');
--   select vault.create_secret('<same value as PROOF_HOOK_SECRET>',
--     'proof_hook_secret');

-- ─── 1. Grant from a verified screenshot (SMS row required) ──────────────────
CREATE OR REPLACE FUNCTION public.approve_submission_with_payment(
  p_submission_id uuid,
  p_payment_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub    public.payment_submissions;
  v_amount numeric(10,2);
  v_price  numeric(10,2);
  v_days   int;
BEGIN
  SELECT * INTO v_sub
    FROM public.payment_submissions WHERE id = p_submission_id
    FOR UPDATE;
  IF NOT FOUND OR v_sub.status <> 'pending' THEN
    RETURN jsonb_build_object('outcome', 'submission_not_pending');
  END IF;
  IF v_sub.user_id IS NULL THEN
    RETURN jsonb_build_object('outcome', 'no_user');
  END IF;

  -- The paid amount must equal the SERVER price for the requested tier/cycle
  -- (mirrors create_pending_payment — a $0.99 payment can't buy an annual pass).
  SELECT amount INTO v_amount FROM public.payments_received WHERE id = p_payment_id;
  v_price := CASE
    WHEN v_sub.tier = 'weekly_pass' AND v_sub.billing_cycle = 'weekly'  THEN 0.99
    WHEN v_sub.tier = 'vibe_pass'   AND v_sub.billing_cycle = 'monthly' THEN 2.99
    WHEN v_sub.tier = 'vibe_pass'   AND v_sub.billing_cycle = 'annual'  THEN 24.99
    ELSE NULL
  END;
  IF v_price IS NULL OR v_amount IS DISTINCT FROM v_price THEN
    RETURN jsonb_build_object('outcome', 'amount_mismatch',
      'paid', v_amount, 'expected', v_price);
  END IF;

  -- Same spend-once gate as the matcher and the Telegram approve path.
  UPDATE public.payments_received
    SET consumed = true
    WHERE id = p_payment_id AND NOT consumed;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('outcome', 'payment_already_used');
  END IF;

  v_days := CASE v_sub.billing_cycle
              WHEN 'annual' THEN 365
              WHEN 'weekly' THEN 7
              ELSE 30
            END;

  UPDATE public.payment_submissions
    SET status      = 'approved',
        reviewed_at = now(),
        reviewed_by = 'auto_vision',
        admin_note  = 'Auto-approved: screenshot matched the EcoCash SMS record.'
    WHERE id = p_submission_id;

  PERFORM public.grant_subscription(
    v_sub.user_id, v_sub.tier, v_sub.billing_cycle, v_days,
    jsonb_build_object(
      'kind', 'screenshot_verified',
      'submission_id', p_submission_id,
      'payment_id', p_payment_id));

  RETURN jsonb_build_object('outcome', 'granted',
    'tier', v_sub.tier, 'billing_cycle', v_sub.billing_cycle);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.approve_submission_with_payment(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_submission_with_payment(uuid, uuid) TO service_role;

-- ─── 2. Fire verification on every new screenshot submission ─────────────────
CREATE OR REPLACE FUNCTION public.notify_proof_submission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url    text;
  v_secret text;
BEGIN
  BEGIN
    SELECT decrypted_secret INTO v_url
      FROM vault.decrypted_secrets WHERE name = 'proof_fn_url' LIMIT 1;
    SELECT decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets WHERE name = 'proof_hook_secret' LIMIT 1;

    IF v_url IS NOT NULL THEN
      PERFORM net.http_post(
        url     := v_url,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-proof-secret', coalesce(v_secret, '')
        ),
        body    := jsonb_build_object('submission_id', NEW.id)
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- Verification is best-effort sugar on top of manual review — its failure
    -- must never block the submission insert.
    RAISE WARNING 'notify_proof_submission(%) failed: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payment_submissions_verify ON public.payment_submissions;
CREATE TRIGGER payment_submissions_verify
  AFTER INSERT ON public.payment_submissions
  FOR EACH ROW
  WHEN (NEW.status = 'pending' AND NEW.proof_url IS NOT NULL)
  EXECUTE FUNCTION public.notify_proof_submission();
