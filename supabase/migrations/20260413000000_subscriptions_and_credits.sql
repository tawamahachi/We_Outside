-- Monetization: Subscriptions, Credit Packs, and Venue Subscriptions
-- Migration: 20260413000000_subscriptions_and_credits.sql

-- ─── Consumer Subscriptions ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tier          text NOT NULL DEFAULT 'explorer'
                  CHECK (tier IN ('explorer','vibe_pass','spot_partner','city_curator')),
  status        text NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active','trialing','past_due','cancelled','expired')),
  billing_cycle text NOT NULL DEFAULT 'annual'
                  CHECK (billing_cycle IN ('monthly','annual')),
  payment_method text,
  amount_usd    numeric(10,2) NOT NULL DEFAULT 0,
  currency      text NOT NULL DEFAULT 'USD',
  started_at    timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz,
  cancelled_at  timestamptz,
  metadata      jsonb DEFAULT '{}',
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

-- Ensure only one active subscription per user
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_subscriptions_active
  ON user_subscriptions(user_id)
  WHERE status IN ('active','trialing');

-- ─── Credit Packs ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS credit_packs (
  id                uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pack_type         text NOT NULL CHECK (pack_type IN ('5_plans','15_plans','40_plans')),
  total_credits     int NOT NULL,
  remaining_credits int NOT NULL,
  price_usd         numeric(10,2) NOT NULL,
  purchased_at      timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz
);

CREATE INDEX IF NOT EXISTS idx_credit_packs_user
  ON credit_packs(user_id);

-- ─── Venue Subscriptions (B2B) ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS venue_subscriptions (
  id                  uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id       uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  tier                text NOT NULL CHECK (tier IN ('spot_partner','city_curator')),
  status              text NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active','trialing','past_due','cancelled','expired')),
  billing_cycle       text NOT NULL DEFAULT 'monthly'
                        CHECK (billing_cycle IN ('monthly','annual')),
  payment_method      text,
  amount_usd          numeric(10,2) NOT NULL DEFAULT 0,
  features            jsonb DEFAULT '{"verified_badge":true,"featured":false}',
  started_at          timestamptz NOT NULL DEFAULT now(),
  current_period_end  timestamptz,
  cancelled_at        timestamptz,
  created_at          timestamptz DEFAULT now(),
  updated_at          timestamptz DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_venue_subscriptions_active
  ON venue_subscriptions(user_id, restaurant_id)
  WHERE status IN ('active','trialing');

-- ─── AI Plan Usage Tracking (monthly counter) ───────────────────────────────

CREATE TABLE IF NOT EXISTS ai_plan_usage (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  month_key   text NOT NULL, -- e.g. '2026-04'
  plan_count  int NOT NULL DEFAULT 0,
  created_at  timestamptz DEFAULT now(),
  updated_at  timestamptz DEFAULT now(),
  UNIQUE(user_id, month_key)
);

-- ─── RPC: Check AI Plan Quota ────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION check_ai_plan_quota(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_tier text;
  v_month text;
  v_used int;
  v_credit_remaining int;
  v_limit int;
  v_allowed boolean;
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

  -- Unlimited tiers
  IF v_tier IN ('vibe_pass','spot_partner','city_curator') THEN
    RETURN jsonb_build_object(
      'allowed', true,
      'tier', v_tier,
      'used', 0,
      'limit', -1,
      'source', 'subscription'
    );
  END IF;

  -- Explorer: check monthly limit (2/month)
  v_month := to_char(now(), 'YYYY-MM');
  v_limit := 2;

  SELECT COALESCE(plan_count, 0) INTO v_used
    FROM ai_plan_usage
    WHERE user_id = p_user_id AND month_key = v_month;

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

  -- Check credit packs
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

-- ─── RPC: Increment AI Plan Usage ───────────────────────────────────────────

CREATE OR REPLACE FUNCTION increment_ai_plan_usage(p_user_id uuid, p_source text DEFAULT 'free_quota')
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_month text;
BEGIN
  v_month := to_char(now(), 'YYYY-MM');

  IF p_source = 'credit_pack' THEN
    -- Decrement the oldest credit pack with remaining credits
    UPDATE credit_packs
      SET remaining_credits = remaining_credits - 1,
          updated_at = now()
      WHERE id = (
        SELECT id FROM credit_packs
        WHERE user_id = p_user_id
          AND remaining_credits > 0
          AND (expires_at IS NULL OR expires_at > now())
        ORDER BY purchased_at ASC
        LIMIT 1
      );
  ELSE
    -- Increment monthly counter
    INSERT INTO ai_plan_usage (user_id, month_key, plan_count)
      VALUES (p_user_id, v_month, 1)
      ON CONFLICT (user_id, month_key)
      DO UPDATE SET plan_count = ai_plan_usage.plan_count + 1,
                    updated_at = now();
  END IF;
END;
$$;

-- ─── RPC: Get User Subscription ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION get_user_subscription(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_sub record;
  v_credits int;
BEGIN
  SELECT * INTO v_sub
    FROM user_subscriptions
    WHERE user_id = p_user_id
      AND status IN ('active','trialing')
    ORDER BY created_at DESC
    LIMIT 1;

  SELECT COALESCE(SUM(remaining_credits), 0) INTO v_credits
    FROM credit_packs
    WHERE user_id = p_user_id
      AND remaining_credits > 0
      AND (expires_at IS NULL OR expires_at > now());

  IF v_sub IS NULL THEN
    RETURN jsonb_build_object(
      'tier', 'explorer',
      'status', 'active',
      'billing_cycle', 'none',
      'current_period_end', null,
      'credit_balance', v_credits
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_sub.id,
    'tier', v_sub.tier,
    'status', v_sub.status,
    'billing_cycle', v_sub.billing_cycle,
    'payment_method', v_sub.payment_method,
    'amount_usd', v_sub.amount_usd,
    'current_period_end', v_sub.current_period_end,
    'started_at', v_sub.started_at,
    'credit_balance', v_credits
  );
END;
$$;

-- ─── RLS Policies ────────────────────────────────────────────────────────────

ALTER TABLE user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE venue_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_plan_usage ENABLE ROW LEVEL SECURITY;

-- Users can read their own subscriptions
CREATE POLICY "Users can view own subscriptions"
  ON user_subscriptions FOR SELECT
  USING (auth.uid() = user_id);

-- Users can read their own credit packs
CREATE POLICY "Users can view own credit packs"
  ON credit_packs FOR SELECT
  USING (auth.uid() = user_id);

-- Users can read their own venue subscriptions
CREATE POLICY "Users can view own venue subscriptions"
  ON venue_subscriptions FOR SELECT
  USING (auth.uid() = user_id);

-- Users can read their own AI plan usage
CREATE POLICY "Users can view own ai plan usage"
  ON ai_plan_usage FOR SELECT
  USING (auth.uid() = user_id);

-- Service role (edge functions) can manage all rows via SECURITY DEFINER RPCs
-- No INSERT/UPDATE/DELETE policies for regular users — subscriptions are
-- created/managed by backend functions with service role access.
