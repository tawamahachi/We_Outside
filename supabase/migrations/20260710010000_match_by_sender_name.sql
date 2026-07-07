-- EcoCash pipeline amendment: match by sender NAME, not phone.
--
-- Real merchant confirmation SMSes read:
--   "Transfer Confirmation: USD 1.00 from LUKE MUFARO MATAMBO. Approval Code:
--    PP260426.2212.T3945986 New balance: USD 2.86."
-- There is NO payer phone number in the SMS — only the registered full name.
-- So the matching key becomes (registered name, amount) and the app asks the
-- user for the name on their EcoCash line instead of a phone number.

ALTER TABLE public.payments_received RENAME COLUMN sender_phone TO sender_name;
ALTER TABLE public.pending_payments  RENAME COLUMN payer_phone  TO payer_name;

-- phone_mismatch → sender_mismatch in the exception reason enum.
ALTER TABLE public.payment_exceptions
  DROP CONSTRAINT payment_exceptions_reason_check;
ALTER TABLE public.payment_exceptions
  ADD CONSTRAINT payment_exceptions_reason_check CHECK (reason IN
    ('no_match','amount_mismatch','sender_mismatch','duplicate_ref',
     'expired_window','parse_failed','screenshot_unverified'));

DROP FUNCTION IF EXISTS public.normalize_zw_phone(text);

-- Mirrors normalizeSenderName in lib/ecocash-sms.ts — the two MUST stay in
-- sync so a name stored by the app matches a name parsed from an SMS.
CREATE OR REPLACE FUNCTION public.normalize_sender_name(p_raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT nullif(trim(regexp_replace(upper(coalesce(p_raw, '')), '[^A-Z]+', ' ', 'g')), '')
$$;

-- Re-key the client RPC on payer name. Parameter names changed, so drop first.
DROP FUNCTION IF EXISTS public.create_pending_payment(text, text, text);
CREATE FUNCTION public.create_pending_payment(
  p_tier          text,
  p_billing_cycle text,
  p_payer_name    text
)
RETURNS public.pending_payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_name   text;
  v_amount numeric(10,2);
  v_row    public.pending_payments;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required.';
  END IF;

  v_name := public.normalize_sender_name(p_payer_name);
  -- Two tokens minimum: a lone first name would fuzzy-match far too many
  -- senders when two users pay the same amount in the same window.
  IF v_name IS NULL OR array_length(string_to_array(v_name, ' '), 1) < 2 THEN
    RAISE EXCEPTION 'Enter the full name registered on the EcoCash line (first and last name).';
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
    (user_id, tier, billing_cycle, expected_amount, payer_name, expires_at)
  VALUES
    (v_uid, p_tier, p_billing_cycle, v_amount, v_name, now() + interval '45 minutes')
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_pending_payment(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_pending_payment(text, text, text)
  TO authenticated, service_role;
