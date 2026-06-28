-- Concierge feature-gate + Weekly tier + lifetime free-credit model.
-- Migration: 20260628000000_concierge_gate_and_weekly_tier.sql
--
-- Consumer model is now 3 tiers:
--   explorer    — Free Trial: 3 LIFETIME AI credits (an instant itinerary OR a
--                 concierge conversation each cost 1 credit).
--   weekly_pass — Weekly $0.99/wk: unlimited instant itineraries, NO concierge.
--   vibe_pass   — Monthly $2.99/mo: unlimited itineraries + full concierge.
--
-- The B2B tiers (spot_partner, city_curator) are retired from the consumer
-- model. The dormant `venue_subscriptions` table is left untouched.

-- ─── 1. Migrate any existing consumer rows off the retired tiers ─────────────
UPDATE user_subscriptions
  SET tier = 'vibe_pass'
  WHERE tier IN ('spot_partner', 'city_curator');

-- ─── 2. Recreate tier + billing_cycle CHECK constraints ─────────────────────
ALTER TABLE user_subscriptions
  DROP CONSTRAINT IF EXISTS user_subscriptions_tier_check;
ALTER TABLE user_subscriptions
  ADD CONSTRAINT user_subscriptions_tier_check
  CHECK (tier IN ('explorer', 'weekly_pass', 'vibe_pass'));

ALTER TABLE user_subscriptions
  DROP CONSTRAINT IF EXISTS user_subscriptions_billing_cycle_check;
ALTER TABLE user_subscriptions
  ADD CONSTRAINT user_subscriptions_billing_cycle_check
  CHECK (billing_cycle IN ('weekly', 'monthly', 'annual'));

-- ─── 3. Rewrite check_ai_plan_quota for the lifetime free-credit model ───────
-- Explorer (Free Trial) now gets a LIFETIME pool of 3 credits, shared across
-- instant itineraries AND concierge conversations. Both consume via
-- increment_ai_plan_usage (UNCHANGED — it still writes the current-month row),
-- so lifetime usage = SUM of all of the user's monthly plan_count rows.
CREATE OR REPLACE FUNCTION check_ai_plan_quota(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_tier text;
  v_used int;
  v_credit_remaining int;
  v_limit int := 3;  -- FREE_TRIAL_CREDITS (lifetime) — keep in sync with lib/subscription-tiers.ts
BEGIN
  -- Get user's active subscription tier
  SELECT tier INTO v_tier
    FROM user_subscriptions
    WHERE user_id = p_user_id
      AND status IN ('active','trialing')
    ORDER BY created_at DESC
    LIMIT 1;

  -- Default to explorer if no subscription
  IF v_tier IS NULL THEN
    v_tier := 'explorer';
  END IF;

  -- Paid tiers: unlimited instant itineraries
  IF v_tier IN ('weekly_pass','vibe_pass') THEN
    RETURN jsonb_build_object(
      'allowed', true,
      'tier', v_tier,
      'used', 0,
      'limit', -1,
      'source', 'subscription'
    );
  END IF;

  -- Explorer: lifetime cap (sum plan_count across ALL months, not just current)
  SELECT COALESCE(SUM(plan_count), 0) INTO v_used
    FROM ai_plan_usage
    WHERE user_id = p_user_id;

  IF v_used IS NULL THEN
    v_used := 0;
  END IF;

  IF v_used < v_limit THEN
    RETURN jsonb_build_object(
      'allowed', true,
      'tier', v_tier,
      'used', v_used,
      'limit', v_limit,
      'source', 'free_quota'
    );
  END IF;

  -- Fall back to any purchased credit packs (legacy / dormant)
  SELECT COALESCE(SUM(remaining_credits), 0) INTO v_credit_remaining
    FROM credit_packs
    WHERE user_id = p_user_id
      AND remaining_credits > 0
      AND (expires_at IS NULL OR expires_at > now());

  IF v_credit_remaining > 0 THEN
    RETURN jsonb_build_object(
      'allowed', true,
      'tier', v_tier,
      'used', v_used,
      'limit', v_limit,
      'credits_remaining', v_credit_remaining,
      'source', 'credit_pack'
    );
  END IF;

  -- No quota left
  RETURN jsonb_build_object(
    'allowed', false,
    'tier', v_tier,
    'used', v_used,
    'limit', v_limit,
    'credits_remaining', 0,
    'source', 'none'
  );
END;
$$;

-- NOTE: increment_ai_plan_usage is intentionally NOT redefined here. It still
-- increments the current month's plan_count row, which the lifetime SUM above
-- accounts for. Both itinerary generation and (free-tier) concierge
-- conversation starts call it with p_source='free_quota'.
