import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export const XP_REWARDS = {
  review: 40,
  visit: 60,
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

function levelFloor(level: number): number {
  return Array.from({ length: Math.max(level - 1, 0) }).reduce(
    (sum: number, _, index: number) => sum + 120 + index * 60,
    0,
  );
}

function levelRequirement(level: number): number {
  return levelFloor(level + 1);
}

export function getLevelMeta(xp: number) {
  let level = 1;
  while (xp >= levelRequirement(level)) {
    level += 1;
  }

  const floor = levelFloor(level);
  const next = levelRequirement(level);
  const progress = next === floor ? 1 : (xp - floor) / (next - floor);

  const titles = [
    "Harare Rookie",
    "Neighborhood Regular",
    "Harare Connoisseur",
    "Midnight Cartographer",
    "City Oracle",
  ];

  return {
    level,
    currentLevelFloor: floor,
    nextLevelXp: next,
    progressToNext: Math.max(0, Math.min(progress, 1)),
    title: titles[Math.min(level - 1, titles.length - 1)],
  };
}

export function computeWeekendStreak(
  visits: Array<{ visit_date: string }>,
): number {
  const weekendBuckets = new Set<string>();

  for (const visit of visits) {
    const date = new Date(visit.visit_date);
    const day = date.getDay();
    if (day !== 0 && day !== 6) continue;

    const saturday = new Date(date);
    saturday.setHours(0, 0, 0, 0);
    saturday.setDate(saturday.getDate() - (day === 0 ? 1 : 0));
    weekendBuckets.add(saturday.toISOString().slice(0, 10));
  }

  const weekends = Array.from(weekendBuckets).sort((a, b) =>
    b.localeCompare(a),
  );
  if (!weekends.length) return 0;

  let streak = 0;
  let previousDate: Date | null = null;

  for (const iso of weekends) {
    const current = new Date(`${iso}T00:00:00Z`);
    if (!previousDate) {
      streak += 1;
      previousDate = current;
      continue;
    }

    const diffDays = Math.round(
      (previousDate.getTime() - current.getTime()) / (1000 * 60 * 60 * 24),
    );
    if (diffDays === 7) {
      streak += 1;
      previousDate = current;
      continue;
    }
    break;
  }

  return streak;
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

  await (supabase as any)
    .from("user_public_profiles")
    .upsert(payload, { onConflict: "id" });
}

export async function awardXpEvent(params: {
  eventType: keyof typeof XP_REWARDS | string;
  sourceKey: string;
  points: number;
  metadata?: Record<string, unknown>;
}): Promise<boolean> {
  const userId = await getCurrentUserId();
  const { data, error } = await (supabase as any)
    .from("user_xp_events")
    .upsert(
      {
        user_id: userId,
        event_type: params.eventType,
        source_key: params.sourceKey,
        points: params.points,
        metadata: params.metadata ?? {},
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
  const { data, error } = await (supabase as any)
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
  await (supabase as any).from("user_badges").upsert(
    {
      user_id: params.userId,
      badge_key: params.badgeKey,
      badge_name: params.badgeName,
      description: params.description,
      metadata: params.metadata ?? {},
    },
    {
      onConflict: "user_id,badge_key",
    },
  );
}

export async function refreshUserBadges(): Promise<void> {
  const userId = await getCurrentUserId();

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [reviewsRes, visitsRes, plansRes] = await Promise.all([
    (supabase as any)
      .from("user_reviews")
      .select("restaurant_id", { count: "exact" })
      .eq("user_id", userId),
    (supabase as any)
      .from("user_visits")
      .select("restaurant_id, visit_date")
      .eq("user_id", userId),
    (supabase as any)
      .from("saved_plans")
      .select("id, vibe, people, total_estimated_spend, input_params")
      .eq("user_id", userId),
  ]);

  const reviewCount = reviewsRes.count ?? reviewsRes.data?.length ?? 0;
  const visits = visitsRes.data ?? [];
  const plans = plansRes.data ?? [];

  const visitedThisMonth = new Set(
    visits
      .filter((visit: any) => new Date(visit.visit_date) >= monthStart)
      .map((visit: any) => visit.restaurant_id),
  );

  const dateNightPlans = plans.filter((plan: any) => {
    const vibe = String(
      plan.vibe ?? plan.input_params?.vibe ?? "",
    ).toLowerCase();
    return vibe.includes("romantic") || vibe.includes("date");
  }).length;

  const budgetKingPlans = plans.filter((plan: any) => {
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
      (supabase as any)
        .from("user_xp_events")
        .select("points, created_at, event_type")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      listUserBadges(userId),
      (supabase as any)
        .from("user_saved_spots")
        .select("id", { count: "exact" })
        .eq("user_id", userId),
      (supabase as any)
        .from("user_visits")
        .select("visit_date")
        .eq("user_id", userId)
        .order("visit_date", { ascending: false }),
      (supabase as any)
        .from("user_reviews")
        .select("id", { count: "exact" })
        .eq("user_id", userId),
    ]);

  const xpEvents = xpEventsRes.data ?? [];
  const totalXp = xpEvents.reduce(
    (sum: number, event: any) => sum + Number(event.points ?? 0),
    0,
  );
  const monthlyXp = xpEvents
    .filter((event: any) => new Date(event.created_at) >= monthStart)
    .reduce((sum: number, event: any) => sum + Number(event.points ?? 0), 0);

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
        (event: any) => event.event_type === "shared_plan",
      ).length,
    },
    badges,
  };
}

export async function getMonthlyLeaderboard(
  limit = 10,
): Promise<LeaderboardEntry[]> {
  const { data, error } = await (supabase as any).rpc(
    "get_monthly_leaderboard",
    {
      limit_count: limit,
    },
  );

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to load leaderboard.");
  }

  return data as LeaderboardEntry[];
}
