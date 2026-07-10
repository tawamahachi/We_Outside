-- Unlimited AI credits for designated test accounts.
-- Migration: 20260719000000_unlimited_test_accounts.sql
--
-- check_ai_plan_quota gains an early bypass for accounts listed in
-- test_unlimited_accounts (matched by auth.users.email). Test accounts get
-- source 'unlimited' and are never blocked by the daily/weekly credit caps.
-- increment_ai_plan_usage still records their usage rows (harmless, keeps
-- analytics honest). The curate-vibe per-subject rate limit (150/day) stays
-- as the abuse backstop for everyone.

CREATE TABLE IF NOT EXISTS test_unlimited_accounts (
  email text PRIMARY KEY,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE test_unlimited_accounts ENABLE ROW LEVEL SECURITY;
-- No policies: only SECURITY DEFINER functions (below) can read it.

INSERT INTO test_unlimited_accounts (email, note)
VALUES ('tawandamhch@gmail.com', 'owner test account')
ON CONFLICT (email) DO NOTHING;

CREATE OR REPLACE FUNCTION check_ai_plan_quota(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_daily_limit  int := 5;   -- keep in sync with DAILY_CREDITS in lib/credits.ts
  v_weekly_limit int := 20;  -- keep in sync with WEEKLY_CREDITS in lib/credits.ts
  v_harare_now   timestamp := now() AT TIME ZONE 'Africa/Harare';
  v_day          text;
  v_week_start   text;
  v_used_today   int;
  v_used_week    int;
  v_allowed      boolean;
  v_resets_at    timestamptz;
BEGIN
  -- Test accounts bypass all quota checks.
  IF EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN test_unlimited_accounts t ON lower(u.email) = lower(t.email)
      WHERE u.id = p_user_id
  ) THEN
    RETURN jsonb_build_object(
      'allowed', true,
      'used', 0,
      'limit', 999,
      'used_week', 0,
      'weekly_limit', 999,
      'source', 'unlimited',
      'resets_at', now() + interval '1 day'
    );
  END IF;

  v_day        := to_char(v_harare_now, 'YYYY-MM-DD');
  v_week_start := to_char(date_trunc('week', v_harare_now), 'YYYY-MM-DD'); -- Monday
  -- Next Harare midnight, expressed as an absolute instant.
  v_resets_at  := (date_trunc('day', v_harare_now) + interval '1 day')
                    AT TIME ZONE 'Africa/Harare';

  SELECT COALESCE(plan_count, 0) INTO v_used_today
    FROM ai_plan_usage
    WHERE user_id = p_user_id AND month_key = v_day;
  v_used_today := COALESCE(v_used_today, 0);

  SELECT COALESCE(SUM(plan_count), 0) INTO v_used_week
    FROM ai_plan_usage
    WHERE user_id = p_user_id
      AND month_key BETWEEN v_week_start AND v_day;
  v_used_week := COALESCE(v_used_week, 0);

  v_allowed := v_used_today < v_daily_limit AND v_used_week < v_weekly_limit;

  RETURN jsonb_build_object(
    'allowed', v_allowed,
    'used', v_used_today,
    'limit', v_daily_limit,
    'used_week', v_used_week,
    'weekly_limit', v_weekly_limit,
    'source', CASE WHEN v_allowed THEN 'free_quota' ELSE 'none' END,
    'resets_at', v_resets_at
  );
END;
$$;
