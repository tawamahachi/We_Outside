/**
 * Free-credit allowance — the app is free; these limits protect the AI budget.
 *
 * 1 credit = one instant itinerary generation OR one concierge conversation.
 * Credits reset at midnight (Africa/Harare); the weekly cap runs Mon–Sun.
 *
 * Authoritative enforcement lives in the `check_ai_plan_quota` RPC — keep
 * these in sync with supabase/migrations/20260707120000_free_daily_credits.sql.
 */
export const DAILY_CREDITS = 5;
export const WEEKLY_CREDITS = 20;

/**
 * Max messages allowed within a single (credit-funded) concierge conversation
 * before the user must start a new one. Tunable.
 */
export const CONCIERGE_MAX_MESSAGES = 20;
