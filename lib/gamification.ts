import type { User } from "@supabase/supabase-js";
import { computeWeekendStreak, getLevelMeta } from "./gamification-utils";
import type { Json } from "./database.types";
import { supabase } from "./supabase";
import { hasFeature } from "./subscription-tiers";
import { getCurrentUserSubscriptionSnapshot } from "./subscription-access";

export const XP_REWARDS = {
  review: 40,
  visit: 60,
  plan_visit: 15,
  saved_spot: 12,
  shared_plan: 25,
} as const;

export interface UserBadge {
  id: string;
  badge_key: string;
  badge_name: string;
  description: string;
  metadata: Record<string, unknown>;
  awarded_at: string;
}

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  full_name: string;
  username: string | null;
  avatar_url: string | null;
  xp: number;
  visits: number;
  badges: number;
}

export interface GamificationSummary {
  totalXp: number;
  monthlyXp: number;
  level: number;
  currentLevelFloor: number;
  nextLevelXp: number;
  progressToNext: number;
  title: string;
  streakWeeks: number;
  counts: {
    reviews: number;
    visits: number;
    savedSpots: number;
    sharedPlans: number;
  };
  badges: UserBadge[];
}

function toJsonObject(value: Record<string, unknown> | undefined): Json {
  return (value ?? {}) as unknown as Json;
}

function getPlanInputVibe(inputParams: Json | null): string {
  if (
    !inputParams ||
    typeof inputParams !== "object" ||
    Array.isArray(inputParams)
  ) {
    return "";
  }
  return String((inputParams as { vibe?: string }).vibe ?? "");
}

function createUsername(user: User): string {
  const fromMeta = String(user.user_metadata?.preferred_username ?? "")
    .trim()
    .toLowerCase();
  if (fromMeta) return fromMeta.replace(/[^a-z0-9_]/g, "").slice(0, 24);

  const emailPrefix = String(user.email ?? "explorer")
    .split("@")[0]
    .toLowerCase();
  const normalized = emailPrefix.replace(/[^a-z0-9_]/g, "").slice(0, 18);
  return normalized || `explorer_${user.id.slice(0, 6)}`;
}

function getDisplayName(user: User): string {
  return (
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split("@")[0] ||
    "Explorer"
  );
}

async function getCurrentUserId(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to track progress.");
  return user.id;
}

export async function syncUserProfile(user: User): Promise<void> {
  const payload = {
    id: user.id,
    username: createUsername(user),
    full_name: getDisplayName(user),
    avatar_url: user.user_metadata?.avatar_url ?? null,
    city: "Harare",
  };

  await supabase
    .from("user_public_profiles")
    .upsert(payload, { onConflict: "id" });
}

export async function awardXpEvent(params: {
  eventType: keyof typeof XP_REWARDS | string;
  sourceKey: string;
  points: number;
  metadata?: Record<string, unknown>;
}): Promise<boolean> {
  const snapshot = await getCurrentUserSubscriptionSnapshot();
  if (!snapshot.userId || !hasFeature(snapshot.tier, "xp_badges")) {
    return false;
  }

  const userId = snapshot.userId;
  const { data, error } = await supabase
    .from("user_xp_events")
    .upsert(
      {
        user_id: userId,
        event_type: params.eventType,
        source_key: params.sourceKey,
        points: params.points,
        metadata: toJsonObject(params.metadata),
      },
      {
        onConflict: "user_id,source_key",
        ignoreDuplicates: true,
      },
    )
    .select("id");

  if (error) {
    throw new Error(error.message ?? "Failed to record XP.");
  }

  return Array.isArray(data) && data.length > 0;
}

export async function listUserBadges(userId?: string): Promise<UserBadge[]> {
  const resolvedUserId = userId ?? (await getCurrentUserId());
  const { data, error } = await supabase
    .from("user_badges")
    .select("*")
    .eq("user_id", resolvedUserId)
    .order("awarded_at", { ascending: false });

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to load badges.");
  }

  return data as UserBadge[];
}

async function upsertBadge(params: {
  userId: string;
  badgeKey: string;
  badgeName: string;
  description: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await supabase.from("user_badges").upsert(
    {
      user_id: params.userId,
      badge_key: params.badgeKey,
      badge_name: params.badgeName,
      description: params.description,
      metadata: toJsonObject(params.metadata),
    },
    {
      onConflict: "user_id,badge_key",
    },
  );
}

let _refreshPromise: Promise<void> | null = null;

export function refreshUserBadges(): Promise<void> {
  if (_refreshPromise) return _refreshPromise;

  _refreshPromise = new Promise((resolve) => {
    setTimeout(async () => {
      try {
        await doRefreshUserBadges();
      } finally {
        _refreshPromise = null;
        resolve();
      }
    }, 1000);
  });

  return _refreshPromise;
}

async function doRefreshUserBadges(): Promise<void> {
  const snapshot = await getCurrentUserSubscriptionSnapshot();
  if (!snapshot.userId || !hasFeature(snapshot.tier, "xp_badges")) {
    return;
  }

  const userId = snapshot.userId;

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [reviewsRes, visitsRes, plansRes] = await Promise.all([
    supabase
      .from("user_reviews")
      .select("restaurant_id", { count: "exact" })
      .eq("user_id", userId),
    supabase
      .from("user_visits")
      .select("restaurant_id, visit_date")
      .eq("user_id", userId),
    supabase
      .from("saved_plans")
      .select("id, vibe, people, total_estimated_spend, input_params")
      .eq("user_id", userId),
  ]);

  const reviewCount = reviewsRes.count ?? reviewsRes.data?.length ?? 0;
  const visits = visitsRes.data ?? [];
  const plans = plansRes.data ?? [];

  const visitedThisMonth = new Set(
    visits
      .filter((visit) => new Date(visit.visit_date) >= monthStart)
      .map((visit) => visit.restaurant_id),
  );

  const dateNightPlans = plans.filter((plan) => {
    const vibe = String(
      plan.vibe ?? getPlanInputVibe(plan.input_params) ?? "",
    ).toLowerCase();
    return vibe.includes("romantic") || vibe.includes("date");
  }).length;

  const budgetKingPlans = plans.filter((plan) => {
    const perPerson =
      Number(plan.total_estimated_spend ?? 0) /
      Math.max(Number(plan.people ?? 1), 1);
    return perPerson <= 20;
  }).length;

  if (reviewCount >= 1) {
    await upsertBadge({
      userId,
      badgeKey: "first_review",
      badgeName: "First Review",
      description: "Dropped your first rating in the city.",
    });
  }

  if (visitedThisMonth.size >= 5) {
    await upsertBadge({
      userId,
      badgeKey: "five_restaurants_month",
      badgeName: "5 Restaurants This Month",
      description: "Hit five different restaurants this month.",
      metadata: { count: visitedThisMonth.size },
    });
  }

  if (dateNightPlans >= 3) {
    await upsertBadge({
      userId,
      badgeKey: "date_night_pro",
      badgeName: "Date Night Pro",
      description: "Stacked three romantic routes like a closer.",
      metadata: { count: dateNightPlans },
    });
  }

  if (budgetKingPlans >= 3) {
    await upsertBadge({
      userId,
      badgeKey: "budget_king",
      badgeName: "Budget King",
      description: "Built three great nights under $20 per person.",
      metadata: { count: budgetKingPlans },
    });
  }
}

export async function getGamificationSummary(): Promise<GamificationSummary> {
  const userId = await getCurrentUserId();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [xpEventsRes, badges, savedSpotsRes, visitsRes, reviewsRes] =
    await Promise.all([
      supabase
        .from("user_xp_events")
        .select("points, created_at, event_type")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      listUserBadges(userId),
      supabase
        .from("user_saved_spots")
        .select("id", { count: "exact" })
        .eq("user_id", userId),
      supabase
        .from("user_visits")
        .select("visit_date")
        .eq("user_id", userId)
        .order("visit_date", { ascending: false }),
      supabase
        .from("user_reviews")
        .select("id", { count: "exact" })
        .eq("user_id", userId),
    ]);

  const xpEvents = xpEventsRes.data ?? [];
  const totalXp = xpEvents.reduce(
    (sum: number, event) => sum + Number(event.points ?? 0),
    0,
  );
  const monthlyXp = xpEvents
    .filter((event) => new Date(event.created_at) >= monthStart)
    .reduce((sum: number, event) => sum + Number(event.points ?? 0), 0);

  const { level, currentLevelFloor, nextLevelXp, progressToNext, title } =
    getLevelMeta(totalXp);
  const visits = visitsRes.data ?? [];

  return {
    totalXp,
    monthlyXp,
    level,
    currentLevelFloor,
    nextLevelXp,
    progressToNext,
    title,
    streakWeeks: computeWeekendStreak(visits),
    counts: {
      reviews: reviewsRes.count ?? reviewsRes.data?.length ?? 0,
      visits: visits.length,
      savedSpots: savedSpotsRes.count ?? savedSpotsRes.data?.length ?? 0,
      sharedPlans: xpEvents.filter(
        (event) => event.event_type === "shared_plan",
      ).length,
    },
    badges,
  };
}

export async function getMonthlyLeaderboard(
  limit = 10,
): Promise<LeaderboardEntry[]> {
  const { data, error } = await supabase.rpc("get_monthly_leaderboard");

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to load leaderboard.");
  }

  return (data as LeaderboardEntry[]).slice(0, limit);
}
