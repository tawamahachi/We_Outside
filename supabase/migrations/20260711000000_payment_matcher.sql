-- EcoCash pipeline: the matcher.
--
-- Pairs each parsed incoming payment with the oldest live pending payment by
-- (sender name tokens, exact amount) and grants the subscription — all inside
-- the insert transaction of the SMS row (AFTER INSERT trigger; no extra
-- infrastructure). A transient failure never fails the SMS insert: the trigger
-- swallows the error, the payment stays unconsumed, and the reconciliation
-- cron (later migration) re-runs match_received_payment on it.
--
-- Name matching: both sides are stored normalized (normalize_sender_name).
-- Match when either token set contains the other, so a user who typed
-- "LUKE MATAMBO" still matches the SMS's "LUKE MUFARO MATAMBO". Anything
-- ambiguous or off goes to payment_exceptions — never auto-granted.

CREATE OR REPLACE FUNCTION public.sender_names_match(a text, b text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN coalesce(a, '') = '' OR coalesce(b, '') = '' THEN false
    ELSE string_to_array(a, ' ') <@ string_to_array(b, ' ')
      OR string_to_array(b, ' ') <@ string_to_array(a, ' ')
  END
$$;

CREATE OR REPLACE FUNCTION public.match_received_payment(p_payment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pay  public.payments_received;
  v_pend public.pending_payments;
  v_days int;
BEGIN
  -- Idempotency gate: claim the payment row. Re-runs and concurrent calls
  -- update zero rows and bail — a payment can only ever be spent once.
  UPDATE public.payments_received
    SET consumed = true
    WHERE id = p_payment_id AND parsed_ok AND NOT consumed
    RETURNING * INTO v_pay;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Oldest live intent with matching name + exact amount. SKIP LOCKED means
  -- two payments arriving together can never both claim the same pending.
  -- Window is judged against when the money arrived (received_at), not now(),
  -- so an SMS the forwarder delivered late still matches its pending.
  SELECT * INTO v_pend
    FROM public.pending_payments
    WHERE status = 'pending'
      AND expires_at > v_pay.received_at
      AND currency = v_pay.currency
      AND expected_amount = v_pay.amount
      AND public.sender_names_match(payer_name, v_pay.sender_name)
    ORDER BY created_at
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

  IF FOUND THEN
    v_days := CASE v_pend.billing_cycle
                WHEN 'annual' THEN 365
                WHEN 'weekly' THEN 7
                ELSE 30
              END;
    UPDATE public.pending_payments
      SET status = 'matched', matched_payment_id = v_pay.id
      WHERE id = v_pend.id;
    PERFORM public.grant_subscription(
      v_pend.user_id, v_pend.tier, v_pend.billing_cycle, v_days,
      jsonb_build_object(
        'kind', 'sms',
        'payment_id', v_pay.id,
        'pending_id', v_pend.id,
        'external_ref', v_pay.external_ref));
    -- A pay-first-subscribe-after user gets a no_match exception before the
    -- rematch cron pairs them up — close it so it doesn't linger for the admin.
    UPDATE public.payment_exceptions
      SET status = 'approved', resolved_by = 'auto_match', resolved_at = now()
      WHERE payment_id = v_pay.id AND status = 'open';
    RETURN;
  END IF;

  -- No clean match. Release the claim so a Telegram approve / rematch can
  -- still spend this payment, then file ONE open exception (re-runs from the
  -- reconciliation cron must not re-notify the admin every 10 minutes).
  UPDATE public.payments_received SET consumed = false WHERE id = v_pay.id;

  IF EXISTS (SELECT 1 FROM public.payment_exceptions
             WHERE payment_id = v_pay.id AND status = 'open') THEN
    RETURN;
  END IF;

  -- Probes, most specific first. Each carries enough detail jsonb for the
  -- Telegram message to be actionable without opening the dashboard.

  -- (a) right name + right amount, but the 45-min window had closed.
  SELECT * INTO v_pend
    FROM public.pending_payments
    WHERE status IN ('pending','expired')
      AND expected_amount = v_pay.amount
      AND public.sender_names_match(payer_name, v_pay.sender_name)
      AND expires_at <= v_pay.received_at
      AND expires_at > v_pay.received_at - interval '24 hours'
    ORDER BY expires_at DESC
    LIMIT 1;
  IF FOUND THEN
    INSERT INTO public.payment_exceptions (payment_id, pending_id, reason, detail)
    VALUES (v_pay.id, v_pend.id, 'expired_window', jsonb_build_object(
      'sender_name', v_pay.sender_name,
      'amount', v_pay.amount,
      'external_ref', v_pay.external_ref,
      'pending_expired_at', v_pend.expires_at));
    RETURN;
  END IF;

  -- (b) amount matches a live pending, but the sender name doesn't
  --     (paying from a relative's line, typo in the entered name, ...).
  SELECT * INTO v_pend
    FROM public.pending_payments
    WHERE status = 'pending'
      AND expires_at > v_pay.received_at
      AND expected_amount = v_pay.amount
      AND NOT public.sender_names_match(payer_name, v_pay.sender_name)
    ORDER BY created_at
    LIMIT 1;
  IF FOUND THEN
    INSERT INTO public.payment_exceptions (payment_id, pending_id, reason, detail)
    VALUES (v_pay.id, v_pend.id, 'sender_mismatch', jsonb_build_object(
      'sender_name', v_pay.sender_name,
      'expected_name', v_pend.payer_name,
      'amount', v_pay.amount,
      'external_ref', v_pay.external_ref));
    RETURN;
  END IF;

  -- (c) sender name matches a live pending, but the amount is off.
  SELECT * INTO v_pend
    FROM public.pending_payments
    WHERE status = 'pending'
      AND expires_at > v_pay.received_at
      AND expected_amount <> v_pay.amount
      AND public.sender_names_match(payer_name, v_pay.sender_name)
    ORDER BY created_at
    LIMIT 1;
  IF FOUND THEN
    INSERT INTO public.payment_exceptions (payment_id, pending_id, reason, detail)
    VALUES (v_pay.id, v_pend.id, 'amount_mismatch', jsonb_build_object(
      'sender_name', v_pay.sender_name,
      'amount', v_pay.amount,
      'expected_amount', v_pend.expected_amount,
      'external_ref', v_pay.external_ref));
    RETURN;
  END IF;

  -- (d) nothing close — someone paid without tapping Subscribe first.
  INSERT INTO public.payment_exceptions (payment_id, reason, detail)
  VALUES (v_pay.id, 'no_match', jsonb_build_object(
    'sender_name', v_pay.sender_name,
    'amount', v_pay.amount,
    'external_ref', v_pay.external_ref));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.match_received_payment(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.match_received_payment(uuid) TO service_role;

-- Trigger wrapper: ingest must NEVER fail because matching failed. On error
-- the block rolls back (payment left unconsumed, no partial grant) and the
-- reconciliation cron retries it later.
CREATE OR REPLACE FUNCTION public.trg_match_received_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    PERFORM public.match_received_payment(NEW.id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'match_received_payment(%) failed: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payments_received_match ON public.payments_received;
CREATE TRIGGER payments_received_match
  AFTER INSERT ON public.payments_received
  FOR EACH ROW
  WHEN (NEW.parsed_ok)
  EXECUTE FUNCTION public.trg_match_received_payment();
