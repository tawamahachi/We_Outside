-- Fixes for monetization rollout:
-- 1. credit_packs needs updated_at because increment_ai_plan_usage mutates it
-- 2. keep updated_at fresh when credit packs are consumed

ALTER TABLE credit_packs
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

UPDATE credit_packs
SET updated_at = COALESCE(updated_at, purchased_at, now())
WHERE updated_at IS NULL;

CREATE OR REPLACE FUNCTION increment_ai_plan_usage(
  p_user_id uuid,
  p_source text DEFAULT 'free_quota'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_month text;
BEGIN
  v_month := to_char(now(), 'YYYY-MM');

  IF p_source = 'credit_pack' THEN
    UPDATE credit_packs
    SET remaining_credits = remaining_credits - 1,
        updated_at = now()
    WHERE id = (
      SELECT id
      FROM credit_packs
      WHERE user_id = p_user_id
        AND remaining_credits > 0
        AND (expires_at IS NULL OR expires_at > now())
      ORDER BY purchased_at ASC
      LIMIT 1
    );
  ELSE
    INSERT INTO ai_plan_usage (user_id, month_key, plan_count)
    VALUES (p_user_id, v_month, 1)
    ON CONFLICT (user_id, month_key)
    DO UPDATE SET plan_count = ai_plan_usage.plan_count + 1,
                  updated_at = now();
  END IF;
END;
$$;
