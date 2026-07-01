/**
 * Subscription tier definitions, feature flags, and pricing config.
 *
 * This is the single source of truth for what each tier can do.
 * Every feature gate in the app ultimately calls `hasFeature()` or
 * `getFeatureLimit()` from this file.
 *
 * Consumer-only model (3 tiers):
 *   explorer    — Free Trial: 3 lifetime AI credits (an instant itinerary OR a
 *                 concierge conversation each cost 1 credit). No concierge once spent.
 *   weekly_pass — Weekly $0.99/wk: unlimited instant itineraries, NO concierge.
 *   vibe_pass   — Monthly $2.99/mo: unlimited itineraries + full concierge chat.
 */

// ─── Tier Keys ───────────────────────────────────────────────────────────────

export type TierKey = "explorer" | "weekly_pass" | "vibe_pass";

export type BillingCycle = "weekly" | "monthly" | "annual";

/**
 * Lifetime free AI credits granted to Explorer (Free Trial) users. A credit is
 * spent on either one instant itinerary or starting one concierge conversation.
 * Tunable — change here to adjust the trial.
 */
export const FREE_TRIAL_CREDITS = 3;

/**
 * Max messages allowed within a single (credit-funded) concierge conversation
 * before the user must start a new one. Tunable.
 */
export const CONCIERGE_MAX_MESSAGES = 20;

// ─── Feature Keys ────────────────────────────────────────────────────────────

export type FeatureKey =
  | "ai_date_plans"
  | "concierge_chat"
  | "offline_plan_fallback"
  | "live_pulse_full"
  | "restaurant_menu"
  | "best_time_to_visit"
  | "write_reviews"
  | "xp_badges"
  | "unlimited_favourites"
  | "share_plans"
  | "taxi_fare_estimation"
  | "priority_notifications";

// ─── Tier Definitions ────────────────────────────────────────────────────────

export interface TierPricing {
  weekly_usd: number;
  monthly_usd: number;
  annual_usd: number;
}

export interface TierDefinition {
  key: TierKey;
  name: string;
  tagline: string;
  pricing: TierPricing;
  /** Features this tier grants access to */
  features: Set<FeatureKey>;
  /** Numeric limits for metered features. -1 = unlimited */
  limits: {
    /**
     * Free AI credits. For `explorer` this is a LIFETIME cap (not monthly);
     * paid tiers use -1 (unlimited). The authoritative enforcement lives in the
     * `check_ai_plan_quota` RPC — keep this in sync with FREE_TRIAL_CREDITS.
     */
    ai_plans_per_month: number;
    max_favourites: number;
    /** Max people on a shared plan. -1 = unlimited */
    share_plan_max_people: number;
  };
  /** Badge label shown next to the user's name */
  badgeLabel: string | null;
  /** Tier sort order (lower = more basic) */
  order: number;
}

/** Plan sharing and writing reviews are free for every tier, including the free trial. */
const EXPLORER_FEATURES: FeatureKey[] = ["share_plans", "write_reviews"];

/** Weekly plan: unlimited instant itineraries + consumer perks, but NO concierge. */
const WEEKLY_FEATURES: FeatureKey[] = [
  "ai_date_plans",
  "offline_plan_fallback",
  "live_pulse_full",
  "restaurant_menu",
  "best_time_to_visit",
  "write_reviews",
  "xp_badges",
  "unlimited_favourites",
  "share_plans",
  "taxi_fare_estimation",
  "priority_notifications",
];

/** Monthly plan: everything Weekly has, plus the AI concierge. */
const VIBE_PASS_FEATURES: FeatureKey[] = [...WEEKLY_FEATURES, "concierge_chat"];

export const TIERS: Record<TierKey, TierDefinition> = {
  explorer: {
    key: "explorer",
    name: "Free Trial",
    tagline: "3 free AI credits. No card needed.",
    pricing: { weekly_usd: 0, monthly_usd: 0, annual_usd: 0 },
    features: new Set(EXPLORER_FEATURES),
    limits: {
      ai_plans_per_month: FREE_TRIAL_CREDITS,
      max_favourites: 5,
      share_plan_max_people: -1,
    },
    badgeLabel: null,
    order: 0,
  },
  weekly_pass: {
    key: "weekly_pass",
    name: "Weekly",
    tagline: "Unlimited instant date plans, billed weekly.",
    pricing: { weekly_usd: 0.99, monthly_usd: 0, annual_usd: 0 },
    features: new Set(WEEKLY_FEATURES),
    limits: {
      ai_plans_per_month: -1,
      max_favourites: -1,
      share_plan_max_people: -1,
    },
    badgeLabel: "WEEKLY",
    order: 1,
  },
  vibe_pass: {
    key: "vibe_pass",
    name: "Monthly",
    tagline: "Unlimited plans + your personal AI concierge.",
    pricing: { weekly_usd: 0, monthly_usd: 2.99, annual_usd: 24.99 },
    features: new Set(VIBE_PASS_FEATURES),
    limits: {
      ai_plans_per_month: -1,
      max_favourites: -1,
      share_plan_max_people: -1,
    },
    badgeLabel: "MONTHLY",
    order: 2,
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

export const TIER_ORDER: TierKey[] = ["explorer", "weekly_pass", "vibe_pass"];

/** Check whether a tier grants a specific feature */
export function hasFeature(tier: TierKey, feature: FeatureKey): boolean {
  return TIERS[tier].features.has(feature);
}

/** Get the numeric limit for a metered feature */
export function getFeatureLimit(
  tier: TierKey,
  limit: keyof TierDefinition["limits"],
): number {
  return TIERS[tier].limits[limit];
}

/** Get pricing for a tier + billing cycle */
export function getTierPrice(tier: TierKey, cycle: BillingCycle): number {
  const pricing = TIERS[tier].pricing;
  if (cycle === "annual") return pricing.annual_usd;
  if (cycle === "weekly") return pricing.weekly_usd;
  return pricing.monthly_usd;
}

/** Get the monthly equivalent when paying annually */
export function getAnnualMonthlyEquivalent(tier: TierKey): number {
  return Math.round((TIERS[tier].pricing.annual_usd / 12) * 100) / 100;
}

/** Calculate annual discount percentage */
export function getAnnualDiscount(tier: TierKey): number {
  const monthly = TIERS[tier].pricing.monthly_usd;
  if (monthly === 0) return 0;
  const annualMonthly = TIERS[tier].pricing.annual_usd / 12;
  return Math.round(((monthly - annualMonthly) / monthly) * 100);
}

/** Check whether tierA is at least as high as tierB */
export function isTierAtLeast(tierA: TierKey, tierB: TierKey): boolean {
  return TIERS[tierA].order >= TIERS[tierB].order;
}

/** Get the lowest tier that grants a feature */
export function getMinimumTierForFeature(feature: FeatureKey): TierKey {
  for (const key of TIER_ORDER) {
    if (TIERS[key].features.has(feature)) return key;
  }
  return "vibe_pass";
}

// ─── Credit Packs ────────────────────────────────────────────────────────────
// Retained for backward compatibility but no longer surfaced in the upgrade
// funnel — the paid tiers are flat subscriptions, not credit-based.

export interface CreditPackDef {
  key: string;
  plans: number;
  price_usd: number;
  label: string;
}

export const CREDIT_PACKS: CreditPackDef[] = [
  { key: "5_plans", plans: 5, price_usd: 1.5, label: "5 AI Plans" },
  { key: "15_plans", plans: 15, price_usd: 3.5, label: "15 AI Plans" },
  { key: "40_plans", plans: 40, price_usd: 7.0, label: "40 AI Plans" },
];

// ─── Payment Methods ─────────────────────────────────────────────────────────

export type PaymentMethodKey =
  | "ecocash"
  | "paynow"
  | "innbucks"
  | "onemoney"
  | "visa_mc";

export interface PaymentMethodDef {
  key: PaymentMethodKey;
  label: string;
  description: string;
  available: boolean;
}

export const PAYMENT_METHODS: PaymentMethodDef[] = [
  {
    key: "ecocash",
    label: "EcoCash",
    description: "Pay with your EcoCash wallet",
    available: true,
  },
  {
    key: "paynow",
    label: "Paynow",
    description: "Paynow gateway",
    available: true,
  },
  {
    key: "innbucks",
    label: "InnBucks",
    description: "Pay with InnBucks",
    available: true,
  },
  {
    key: "onemoney",
    label: "OneMoney",
    description: "Pay with OneMoney",
    available: true,
  },
  {
    key: "visa_mc",
    label: "Visa / Mastercard",
    description: "International card payment",
    available: true,
  },
];
