/**
 * Admin dashboard analytics.
 *
 * Calls the `admin_dashboard_metrics` SECURITY DEFINER RPC (guarded by
 * is_app_admin()), which returns every aggregate in a single jsonb payload so the
 * client makes one round-trip and no raw rows are shipped. See
 * supabase/migrations/20260629000000_admin_dashboard_and_visibility.sql.
 *
 * An `editor` gets a redacted payload — the revenue keys and payer identities
 * are stripped server-side (20260805020000), which is why they are optional
 * below. Read them defensively; do not assume the role from their absence.
 */

import { supabase } from "./supabase";

export interface RevenueMetrics {
  approved_total: number;
  approved_mtd: number;
  /** v2 — previous calendar month's approved revenue, for the MoM delta. */
  approved_prev_month?: number;
  approved_30d: number;
  pending_value: number;
  /** v2 — all-time approved revenue keyed by payment method. */
  by_method?: Record<string, number>;
  /** v2 — all-time approved revenue keyed by tier. */
  by_tier?: Record<string, number>;
}

export interface ExpiringSubscription {
  email: string | null;
  tier: string;
  ends_on: string; // "YYYY-MM-DD"
}

export interface SignupDailyPoint {
  day: string; // "YYYY-MM-DD"
  count: number;
}

export interface SubscriberMetrics {
  total_users: number;
  /** v2 — true registered-user count (auth.users). */
  users_total?: number;
  /** v2 — distinct users with at least one approved payment (funnel). */
  ever_paid?: number;
  active_paid: number;
  /** Active/trialing counts keyed by tier, e.g. { explorer: 10, vibe_pass: 4 }. */
  by_tier: Record<string, number>;
  new_mtd: number;
  cancelled_mtd: number;
  /** v2 — paid subs whose period ends within 7 days (renewal risk). */
  expiring_7d?: number;
  expiring_list?: ExpiringSubscription[];
  /** v2 — signups per day, last 14 days, zero-filled. */
  signups_daily?: SignupDailyPoint[];
}

export interface EngagementMetrics {
  ai_plans_mtd: number;
  saved_plans_total: number;
  completed_plans: number;
  saved_plans_7d: number;
  /** v2 */
  reviews_total?: number;
  avg_rating?: number | null;
  saved_spots_total?: number;
}

export interface TopVenue {
  name: string;
  saves: number;
  reviews: number;
  avg_rating: number | null;
}

export interface PendingMetrics {
  payments: number;
  photos: number;
}

export interface CatalogMetrics {
  venues: number;
  venues_hidden: number;
  venues_no_menu: number;
  venues_no_coords: number;
  branches: number;
  menu_items: number;
  approved_photos: number;
}

export interface RevenueDailyPoint {
  day: string; // "YYYY-MM-DD"
  amount: number;
}

export interface RecentPayment {
  id: string;
  user_email: string | null;
  tier: string | null;
  amount_usd: number | null;
  status: string;
  created_at: string;
}

export interface DashboardMetrics {
  generated_at: string;
  /** Admins only — stripped for editors. */
  revenue?: RevenueMetrics;
  subscribers: SubscriberMetrics;
  engagement: EngagementMetrics;
  pending: PendingMetrics;
  catalog: CatalogMetrics;
  /** v2 — venues ranked by saves + reviews. */
  top_venues?: TopVenue[];
  /** Admins only — stripped for editors. */
  revenue_daily?: RevenueDailyPoint[];
  /** AI itineraries + concierge starts per day, last 14 days, zero-filled (Harare-local). */
  ai_generations_daily?: SignupDailyPoint[];
  /** Distinct AI users per day, last 14 days, zero-filled (Harare-local). */
  active_users_daily?: SignupDailyPoint[];
  /** Saved itineraries created per day, last 14 days, zero-filled. */
  saved_plans_daily?: SignupDailyPoint[];
  /** Admins only — stripped for editors. */
  recent_payments?: RecentPayment[];
}

/**
 * Fetch the full admin dashboard payload. Throws if the caller is not an admin
 * (the RPC raises) or the request fails.
 */
export async function getAdminDashboardMetrics(): Promise<DashboardMetrics> {
  const { data, error } = await (supabase as any).rpc("admin_dashboard_metrics");

  if (error) {
    throw new Error(error.message ?? "Failed to load dashboard metrics.");
  }
  if (!data) {
    throw new Error("No dashboard metrics returned.");
  }

  return data as DashboardMetrics;
}
