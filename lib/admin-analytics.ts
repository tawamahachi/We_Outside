/**
 * Admin dashboard analytics.
 *
 * Calls the `admin_dashboard_metrics` SECURITY DEFINER RPC (guarded by
 * is_app_admin()), which returns every aggregate in a single jsonb payload so the
 * client makes one round-trip and no raw rows are shipped. See
 * supabase/migrations/20260629000000_admin_dashboard_and_visibility.sql.
 */

import { supabase } from "./supabase";

export interface RevenueMetrics {
  approved_total: number;
  approved_mtd: number;
  approved_30d: number;
  pending_value: number;
}

export interface SubscriberMetrics {
  total_users: number;
  active_paid: number;
  /** Active/trialing counts keyed by tier, e.g. { explorer: 10, vibe_pass: 4 }. */
  by_tier: Record<string, number>;
  new_mtd: number;
  cancelled_mtd: number;
}

export interface EngagementMetrics {
  ai_plans_mtd: number;
  saved_plans_total: number;
  completed_plans: number;
  saved_plans_7d: number;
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
  revenue: RevenueMetrics;
  subscribers: SubscriberMetrics;
  engagement: EngagementMetrics;
  pending: PendingMetrics;
  catalog: CatalogMetrics;
  revenue_daily: RevenueDailyPoint[];
  recent_payments: RecentPayment[];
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
