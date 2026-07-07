-- EcoCash pipeline: reconciliation crons (pg_cron, same pattern as
-- 20260708020000_scheduled_reembed.sql).
--
--  1. expire-pending-payments    (*/5)  — flip stale pending intents to expired.
--  2. rematch-unconsumed-payments (*/10) — re-run the matcher on parsed,
--     unspent payments from the last 24h. This is the retry path for:
--       * transient matcher failures (trigger swallowed an error),
--       * pay-first users (SMS landed before they tapped Subscribe — once
--         their pending exists, this pairs them up and auto-closes the
--         earlier no_match exception).
--     match_received_payment is idempotent and files at most one open
--     exception per payment, so re-running it every 10 minutes is quiet.
--  3. payment-daily-summary      (18:00 UTC = 20:00 Harare) — one-line digest
--     to Telegram: matched count, revenue, open exceptions, and stale
--     unmatched payments (the "nothing else caught it" audit net).

-- ─── 1. Expire stale pending intents ─────────────────────────────────────────
select cron.schedule(
  'expire-pending-payments',
  '*/5 * * * *',
  $$update public.pending_payments
      set status = 'expired'
      where status = 'pending' and expires_at < now()$$
);

-- ─── 2. Re-run the matcher on unspent payments ───────────────────────────────
CREATE OR REPLACE FUNCTION public.rematch_unconsumed_payments()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT id FROM public.payments_received
      WHERE parsed_ok AND NOT consumed
        AND received_at > now() - interval '24 hours'
      ORDER BY received_at
  LOOP
    BEGIN
      PERFORM public.match_received_payment(r.id);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'rematch %: %', r.id, SQLERRM;
    END;
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.rematch_unconsumed_payments() FROM PUBLIC;

select cron.schedule(
  'rematch-unconsumed-payments',
  '*/10 * * * *',
  'select public.rematch_unconsumed_payments()'
);

-- ─── 3. Daily Telegram digest ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.send_daily_payment_summary()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url     text;
  v_secret  text;
  v_matched int;
  v_revenue numeric(10,2);
  v_open    int;
  v_stale   int;
  v_text    text;
BEGIN
  SELECT count(*), coalesce(sum(pr.amount), 0)
    INTO v_matched, v_revenue
    FROM public.pending_payments pp
    JOIN public.payments_received pr ON pr.id = pp.matched_payment_id
    WHERE pp.status = 'matched'
      AND pr.received_at > now() - interval '24 hours';

  SELECT count(*) INTO v_open
    FROM public.payment_exceptions WHERE status = 'open';

  -- Parsed payments older than 24h that were never spent and have no open
  -- exception: nothing else will surface these, so the digest must.
  SELECT count(*) INTO v_stale
    FROM public.payments_received pr
    WHERE pr.parsed_ok AND NOT pr.consumed
      AND pr.received_at < now() - interval '24 hours'
      AND NOT EXISTS (SELECT 1 FROM public.payment_exceptions e
                      WHERE e.payment_id = pr.id AND e.status = 'open');

  v_text := format(
    '📊 We Outside daily: %s payment%s matched ($%s revenue) in the last 24h. %s exception%s open.%s',
    v_matched, CASE WHEN v_matched = 1 THEN '' ELSE 's' END, v_revenue,
    v_open, CASE WHEN v_open = 1 THEN '' ELSE 's' END,
    CASE WHEN v_stale > 0
         THEN format(' ⚠️ %s older payment(s) still unmatched — check payments_received.', v_stale)
         ELSE '' END);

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
      body    := jsonb_build_object('summary', v_text)
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'send_daily_payment_summary failed: %', SQLERRM;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.send_daily_payment_summary() FROM PUBLIC;

select cron.schedule(
  'payment-daily-summary',
  '0 18 * * *',   -- 18:00 UTC = 20:00 Harare (CAT)
  'select public.send_daily_payment_summary()'
);
