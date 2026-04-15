import { supabase } from "./supabase";
import { trackEvent } from "./analytics";
import { XP_REWARDS, awardXpEvent, refreshUserBadges } from "./gamification";
import { hasFeature } from "./subscription-tiers";
import { getCurrentUserSubscriptionSnapshot } from "./subscription-access";

export interface UserReview {
  id: string;
  restaurant_id: string;
  user_id: string;
  rating: number;
  body: string | null;
  created_at: string;
  // joined via RPC or separate query
  user_name?: string;
  user_avatar?: string;
}

export const WRITE_REVIEW_GATE_ERROR = "WRITE_REVIEW_GATE_REQUIRED";

/** Fetch the 20 most recent reviews for a restaurant */
export async function getReviews(restaurantId: string): Promise<UserReview[]> {
  const { data, error } = await supabase
    .from("user_reviews")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error || !data) return [];
  
  const reviews = data as UserReview[];
  if (reviews.length === 0) return reviews;

  const userIds = Array.from(new Set(reviews.map((r) => r.user_id)));
  const { data: profiles } = await supabase
    .from("user_public_profiles")
    .select("id, full_name, avatar_url")
    .in("id", userIds);

  const profilesMap = new Map((profiles || []).map((p) => [p.id, p]));

  return reviews.map((r) => {
    const p = profilesMap.get(r.user_id);
    return {
      ...r,
      user_name: p?.full_name ?? undefined,
      user_avatar: p?.avatar_url ?? undefined,
    };
  });
}

/** Return the current user's review for a restaurant, or null */
export async function getMyReview(
  restaurantId: string,
): Promise<UserReview | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("user_reviews")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data) return null;
  return data as UserReview;
}

/** Submit or update a review.  Returns the saved review or throws. */
export async function submitReview(
  restaurantId: string,
  rating: number,
  body: string,
): Promise<UserReview> {
  const snapshot = await getCurrentUserSubscriptionSnapshot();
  if (!snapshot.userId) {
    throw new Error("Must be signed in to leave a review.");
  }
  if (!hasFeature(snapshot.tier, "write_reviews")) {
    throw new Error(WRITE_REVIEW_GATE_ERROR);
  }

  const payload = {
    restaurant_id: restaurantId,
    user_id: snapshot.userId,
    rating,
    body: body.trim() || null,
  };

  const { data, error } = await supabase
    .from("user_reviews")
    .upsert(payload, { onConflict: "restaurant_id,user_id" })
    .select()
    .single();

  if (error || !data)
    throw new Error(error?.message ?? "Failed to submit review.");

  try {
    await awardXpEvent({
      eventType: "review",
      sourceKey: `review:${restaurantId}`,
      points: XP_REWARDS.review,
      metadata: { restaurantId, rating },
    });
    await refreshUserBadges();
  } catch {}

  trackEvent("review_submitted", {
    restaurant_id: restaurantId,
    rating,
    has_body: Boolean(body.trim()),
  }).catch(() => {});

  return data as UserReview;
}

/** Delete the current user's review for a restaurant */
export async function deleteMyReview(restaurantId: string): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("user_reviews")
    .delete()
    .eq("restaurant_id", restaurantId)
    .eq("user_id", user.id);
}

/** Compute an average rating string from a review list */
export function computeAvgRating(reviews: UserReview[]): string {
  if (reviews.length === 0) return "–";
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  return (sum / reviews.length).toFixed(1);
}
