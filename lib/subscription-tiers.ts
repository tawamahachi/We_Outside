/**
 * Subscription tier definitions, feature flags, and pricing config.
 *
 * This is the single source of truth for what each tier can do.
 * Every feature gate in the app ultimately calls `hasFeature()` or
 * `getFeatureLimit()` from this file.
 */

// ─── Tier Keys ───────────────────────────────────────────────────────────────

export type TierKey = "explorer" | "vibe_pass" | "spot_partner" | "city_curator";

export type BillingCycle = "monthly" | "annual";

// ─── Feature Keys ────────────────────────────────────────────────────────────

export type FeatureKey =
  | "ai_date_plans"
  | "offline_plan_fallback"
  | "live_pulse_full"
  | "best_time_to_visit"
  | "write_reviews"
  | "reply_reviews"
  | "xp_badges"
  | "unlimited_favourites"
  | "share_plans"
  | "taxi_fare_estimation"
  | "priority_notifications"
  | "venue_verified_badge"
  | "venue_featured_placement"
  | "venue_menu_management"
  | "venue_photo_management"
  | "venue_occupancy_analytics"
  | "venue_ai_recommends"
  | "venue_push_promos"
  | "venue_qr_checkin"
  | "venue_monthly_report"
  | "multi_venue_management"
  | "event_curation"
  | "group_plan_sharing"
  | "app_wide_banner"
  | "ai_routes_to_venue"
  | "advanced_analytics"
  | "dedicated_onboarding";

// ─── Tier Definitions ────────────────────────────────────────────────────────

export interface TierPricing {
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
    ai_plans_per_month: number;
    max_favourites: number;
    /** Max people on a shared plan. -1 = unlimited */
    share_plan_max_people: number;
    /** Push promos per month for venue owners. 0 = not available */
    venue_push_promos_per_month: number;
  };
  /** Is this a B2B tier (venue/business)? */
  isB2B: boolean;
  /** Badge label shown next to the user's name */
  badgeLabel: string | null;
  /** Tier sort order (lower = more basic) */
  order: number;
}

const EXPLORER_FEATURES: FeatureKey[] = [];

const VIBE_PASS_FEATURES: FeatureKey[] = [
  "ai_date_plans",
  "offline_plan_fallback",
  "live_pulse_full",
  "best_time_to_visit",
  "write_reviews",
  "xp_badges",
  "unlimited_favourites",
  "share_plans",
  "taxi_fare_estimation",
  "priority_notifications",
];

const SPOT_PARTNER_FEATURES: FeatureKey[] = [
  ...VIBE_PASS_FEATURES,
  "venue_verified_badge",
  "venue_featured_placement",
  "venue_menu_management",
  "venue_photo_management",
  "venue_occupancy_analytics",
  "venue_ai_recommends",
  "venue_push_promos",
  "venue_qr_checkin",
  "venue_monthly_report",
  "reply_reviews",
];

const CITY_CURATOR_FEATURES: FeatureKey[] = [
  ...SPOT_PARTNER_FEATURES,
  "multi_venue_management",
  "event_curation",
  "group_plan_sharing",
  "app_wide_banner",
  "ai_routes_to_venue",
  "advanced_analytics",
  "dedicated_onboarding",
];

export const TIERS: Record<TierKey, TierDefinition> = {
  explorer: {
    key: "explorer",
    name: "Explorer",
    tagline: "Always free. No card needed.",
    pricing: { monthly_usd: 0, annual_usd: 0 },
    features: new Set(EXPLORER_FEATURES),
    limits: {
      ai_plans_per_month: 2,
      max_favourites: 5,
      share_plan_max_people: 0,
      venue_push_promos_per_month: 0,
    },
    isB2B: false,
    badgeLabel: null,
    order: 0,
  },
  vibe_pass: {
    key: "vibe_pass",
    name: "Vibe Pass",
    tagline: "Unlimited AI planning & full city access.",
    pricing: { monthly_usd: 2.99, annual_usd: 24.99 },
    features: new Set(VIBE_PASS_FEATURES),
    limits: {
      ai_plans_per_month: -1,
      max_favourites: -1,
      share_plan_max_people: 2,
      venue_push_promos_per_month: 0,
    },
    isB2B: false,
    badgeLabel: "VIBE PASS",
    order: 1,
  },
  spot_partner: {
    key: "spot_partner",
    name: "Spot Partner",
    tagline: "Get your venue discovered by AI.",
    pricing: { monthly_usd: 19.99, annual_usd: 199.99 },
    features: new Set(SPOT_PARTNER_FEATURES),
    limits: {
      ai_plans_per_month: -1,
      max_favourites: -1,
      share_plan_max_people: -1,
      venue_push_promos_per_month: 5,
    },
    isB2B: true,
    badgeLabel: "SPOT PARTNER",
    order: 2,
  },
  city_curator: {
    key: "city_curator",
    name: "City Curator",
    tagline: "Multi-venue management for promoters & orgs.",
    pricing: { monthly_usd: 49.99, annual_usd: 499.99 },
    features: new Set(CITY_CURATOR_FEATURES),
    limits: {
      ai_plans_per_month: -1,
      max_favourites: -1,
      share_plan_max_people: -1,
      venue_push_promos_per_month: -1,
    },
    isB2B: true,
    badgeLabel: "CITY CURATOR",
    order: 3,
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

export const TIER_ORDER: TierKey[] = [
  "explorer",
  "vibe_pass",
  "spot_partner",
  "city_curator",
];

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
  if (cycle === "annual") return TIERS[tier].pricing.annual_usd;
  return TIERS[tier].pricing.monthly_usd;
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
  return "city_curator";
}

// ─── Credit Packs ────────────────────────────────────────────────────────────

export interface CreditPackDef {
  key: string;
  plans: number;
  price_usd: number;
  label: string;
}

export const CREDIT_PACKS: CreditPackDef[] = [
  { key: "5_plans", plans: 5, price_usd: 1.50, label: "5 AI Plans" },
  { key: "15_plans", plans: 15, price_usd: 3.50, label: "15 AI Plans" },
  { key: "40_plans", plans: 40, price_usd: 7.00, label: "40 AI Plans" },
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
