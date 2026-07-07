-- EcoCash pipeline: Telegram exception notifications + one-tap resolution.
--
-- Every new payment_exceptions row fires a pg_net POST to the notify-telegram
-- edge function (same Vault + shared-secret pattern as the welcome email and
-- embed-venues cron). The function's Approve/Reject buttons call back into
-- resolve_payment_exception() below via HMAC-signed links.
--
-- ONE-TIME VAULT SETUP (SQL editor, not committed — values live in Vault):
--   select vault.create_secret(
--     'https://<project-ref>.supabase.co/functions/v1/notify-telegram',
--     'telegram_fn_url');
--   select vault.create_secret('<same value as TELEGRAM_HOOK_SECRET>',
--     'telegram_hook_secret');

-- ─── 1. Resolve an exception (single-use, atomic resolve + grant) ─────────────
CREATE OR REPLACE FUNCTION public.resolve_payment_exception(
  p_exception_id uuid,
  p_decision text            -- 'approved' | 'rejected'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ex   public.payment_exceptions;
  v_pend public.pending_payments;
  v_days int;
BEGIN
  IF p_decision NOT IN ('approved','rejected') THEN
    RAISE EXCEPTION 'Invalid decision: %', p_decision;
  END IF;

  -- Single-use gate: only an OPEN exception transitions. A second click
  -- updates zero rows and reports "already_resolved".
  UPDATE public.payment_exceptions
    SET status = p_decision, resolved_by = 'telegram', resolved_at = now()
    WHERE id = p_exception_id AND status = 'open'
    RETURNING * INTO v_ex;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'outcome', 'already_resolved');
  END IF;

  IF p_decision = 'rejected' THEN
    RETURN jsonb_build_object('ok', true, 'outcome', 'rejected');
  END IF;

  -- Approving needs both a payment to spend and a pending to say who/what.
  -- no_match / duplicate_ref / parse_failed have no pending → acknowledge only.
  IF v_ex.payment_id IS NULL OR v_ex.pending_id IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'outcome', 'acknowledged');
  END IF;

  SELECT * INTO v_pend
    FROM public.pending_payments WHERE id = v_ex.pending_id
    FOR UPDATE;

  -- Same spend-once gate as the matcher.
  UPDATE public.payments_received
    SET consumed = true
    WHERE id = v_ex.payment_id AND NOT consumed;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', true, 'outcome', 'payment_already_used');
  END IF;

  v_days := CASE v_pend.billing_cycle
              WHEN 'annual' THEN 365
              WHEN 'weekly' THEN 7
              ELSE 30
            END;

  UPDATE public.pending_payments
    SET status = 'matched', matched_payment_id = v_ex.payment_id
    WHERE id = v_pend.id;

  PERFORM public.grant_subscription(
    v_pend.user_id, v_pend.tier, v_pend.billing_cycle, v_days,
    jsonb_build_object(
      'kind', 'exception_approved',
      'exception_id', v_ex.id,
      'payment_id', v_ex.payment_id,
      'reason', v_ex.reason));

  RETURN jsonb_build_object('ok', true, 'outcome', 'granted',
    'tier', v_pend.tier, 'billing_cycle', v_pend.billing_cycle);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.resolve_payment_exception(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_payment_exception(uuid, text) TO service_role;

-- ─── 2. Fire a Telegram alert on every new exception ─────────────────────────
CREATE OR REPLACE FUNCTION public.notify_payment_exception()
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
      FROM vault.decrypted_secrets WHERE name = 'telegram_fn_url' LIMIT 1;
    SELECT decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets WHERE name = 'telegram_hook_secret' LIMIT 1;

    IF v_url IS NOT NULL THEN
      PERFORM net.http_post(
        url     := v_url,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-telegram-secret', coalesce(v_secret, '')
        ),
        body    := jsonb_build_object('exception_id', NEW.id)
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- Alerting must never fail the transaction that created the exception;
    -- unnotified rows (notified_at IS NULL) surface in the daily summary.
    RAISE WARNING 'notify_payment_exception(%) failed: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payment_exceptions_notify ON public.payment_exceptions;
CREATE TRIGGER payment_exceptions_notify
  AFTER INSERT ON public.payment_exceptions
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_payment_exception();
