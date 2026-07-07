-- Free app with daily/weekly AI credits — replaces the paid-tier quota model.
-- Migration: 20260716000000_free_daily_credits.sql
-- (Timestamp follows the future-dated EcoCash pipeline migrations already
-- applied remotely; actual date is 2026-07-07.)
--
-- Every signed-in user gets the same allowance:
--   5 credits/day, 20 credits/week (1 credit = one instant itinerary
--   generation OR one concierge conversation).
-- Days reset at midnight Africa/Harare; the week starts Monday (Harare).
--
-- Tiers are ignored entirely. user_subscriptions / credit_packs /
-- get_user_subscription are left in place, dormant — the paid model lives on
-- the legacy/paid-subscriptions branch.
--
-- ai_plan_usage is reused as-is: month_key is text, so we now write DAY keys
-- ('2026-07-07') into it. Legacy month rows ('2026-07') sort strictly below
-- any 'YYYY-MM-DD' key of that month (shorter string is a prefix), so a
-- BETWEEN week_start AND today filter naturally excludes them.

-- ─── check_ai_plan_quota: daily + weekly window ──────────────────────────────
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

-- ─── increment_ai_plan_usage: upsert today's day-key row ─────────────────────
-- p_source is kept for signature compatibility with existing clients but no
-- longer routes to credit packs.
CREATE OR REPLACE FUNCTION increment_ai_plan_usage(
  p_user_id uuid,
  p_source text DEFAULT 'free_quota'
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_day text := to_char(now() AT TIME ZONE 'Africa/Harare', 'YYYY-MM-DD');
BEGIN
  INSERT INTO ai_plan_usage (user_id, month_key, plan_count)
  VALUES (p_user_id, v_day, 1)
  ON CONFLICT (user_id, month_key)
  DO UPDATE SET plan_count = ai_plan_usage.plan_count + 1,
                updated_at = now();
END;
$$;
