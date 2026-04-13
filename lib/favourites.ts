import AsyncStorage from "@react-native-async-storage/async-storage";
import { trackEvent } from "./analytics";
import { XP_REWARDS, awardXpEvent, refreshUserBadges } from "./gamification";
import { supabase } from "./supabase";

const STORAGE_KEY = "saved_restaurants";

export interface SavedEntry {
  slug: string;
  name: string;
  savedAt: string;
}

async function loadLocalAll(): Promise<Record<string, SavedEntry>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function saveLocalAll(data: Record<string, SavedEntry>): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

async function getSignedInUserId(): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

async function getRestaurantIdBySlug(slug: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("restaurants")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();

  if (error || !data) return null;
  return data.id as string;
}

async function getRemoteSaved(userId: string): Promise<SavedEntry[]> {
  const { data, error } = await supabase
    .from("user_saved_spots")
    .select("restaurant_id, saved_at")
    .eq("user_id", userId)
    .order("saved_at", { ascending: false });

  if (error || !data) return [];

  const restaurantIds = data.map((row) => row.restaurant_id);
  if (restaurantIds.length === 0) return [];

  const { data: restaurants } = await supabase
    .from("restaurants")
    .select("id, slug, name")
    .in("id", restaurantIds);

  const restaurantById = new Map(
    (restaurants ?? []).map((restaurant) => [
      restaurant.id,
      { slug: restaurant.slug, name: restaurant.name },
    ]),
  );

  return data
    .map((row) => {
      const restaurant = restaurantById.get(row.restaurant_id);
      if (!restaurant) return null;
      return {
        slug: restaurant.slug,
        name: restaurant.name,
        savedAt: row.saved_at,
      } satisfies SavedEntry;
    })
    .filter((entry): entry is SavedEntry => Boolean(entry));
}

export async function syncLocalSavedToRemote(): Promise<void> {
  const userId = await getSignedInUserId();
  if (!userId) return;

  const local = await loadLocalAll();
  const entries = Object.values(local);
  if (entries.length === 0) return;

  const { data: restaurants } = await supabase
    .from("restaurants")
    .select("id, slug")
    .in(
      "slug",
      entries.map((entry) => entry.slug),
    );

  const restaurantBySlug = new Map<string, string>();
  for (const restaurant of restaurants ?? []) {
    restaurantBySlug.set(restaurant.slug, restaurant.id);
  }

  const payload = entries
    .map((entry) => {
      const restaurantId = restaurantBySlug.get(entry.slug);
      if (!restaurantId) return null;
      return {
        user_id: userId,
        restaurant_id: restaurantId,
        saved_at: entry.savedAt,
      };
    })
    .filter(
      (
        entry,
      ): entry is {
        user_id: string;
        restaurant_id: string;
        saved_at: string;
      } => Boolean(entry),
    );

  if (payload.length > 0) {
    await supabase.from("user_saved_spots").upsert(payload, {
      onConflict: "user_id,restaurant_id",
      ignoreDuplicates: true,
    });
  }
}

export async function getSaved(): Promise<SavedEntry[]> {
  const userId = await getSignedInUserId();
  if (!userId) {
    const all = await loadLocalAll();
    return Object.values(all).sort(
      (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime(),
    );
  }

  await syncLocalSavedToRemote();
  const remote = await getRemoteSaved(userId);

  const mergedLocal: Record<string, SavedEntry> = {};
  for (const entry of remote) mergedLocal[entry.slug] = entry;
  await saveLocalAll(mergedLocal);

  return remote;
}

export async function isSaved(slug: string): Promise<boolean> {
  const userId = await getSignedInUserId();
  if (!userId) {
    const all = await loadLocalAll();
    return slug in all;
  }

  const { data, error } = await supabase
    .from("user_saved_spots")
    .select("id, restaurants!inner(slug)")
    .eq("user_id", userId)
    .eq("restaurants.slug", slug)
    .maybeSingle();

  return !error && !!data;
}

export const FREE_TIER_FAVOURITES_LIMIT = 5;

/**
 * Toggles a restaurant saved/unsaved.
 * Returns `true` when saved, `false` when removed, or `"quota_exceeded"` when the
 * Explorer (free) tier limit is reached — so the caller can show the paywall.
 */
export async function toggleSave(
  slug: string,
  name: string,
): Promise<boolean | "quota_exceeded"> {
  const local = await loadLocalAll();
  const userId = await getSignedInUserId();

  // ── Remove if already saved ───────────────────────────────────────────────
  if (slug in local) {
    delete local[slug];
    await saveLocalAll(local);
    trackEvent("saved_spot_removed", { slug, name }).catch(() => {});

    if (userId) {
      const restaurantId = await getRestaurantIdBySlug(slug);
      if (restaurantId) {
        await supabase
          .from("user_saved_spots")
          .delete()
          .eq("user_id", userId)
          .eq("restaurant_id", restaurantId);
      }
    }

    return false;
  }

  // ── Quota check for Explorer tier ────────────────────────────────────────
  if (userId) {
    try {
      const { data: subData } = await supabase.rpc("get_user_subscription", {
        p_user_id: userId,
      });
      const sub = subData as Record<string, unknown> | null;
      const tier = (sub?.tier as string) ?? "explorer";

      if (tier === "explorer") {
        const currentCount = Object.keys(local).length;
        if (currentCount >= FREE_TIER_FAVOURITES_LIMIT) {
          return "quota_exceeded";
        }
      }
    } catch {
      // Subscription check failed — fallback to local count check
      if (Object.keys(local).length >= FREE_TIER_FAVOURITES_LIMIT) {
        return "quota_exceeded";
      }
    }
  } else {
    // Not signed in — enforce local cap
    if (Object.keys(local).length >= FREE_TIER_FAVOURITES_LIMIT) {
      return "quota_exceeded";
    }
  }

  // ── Save ──────────────────────────────────────────────────────────────────
  const savedAt = new Date().toISOString();
  local[slug] = { slug, name, savedAt };
  await saveLocalAll(local);
  trackEvent("saved_spot_added", { slug, name }).catch(() => {});

  if (userId) {
    const restaurantId = await getRestaurantIdBySlug(slug);
    if (restaurantId) {
      await supabase.from("user_saved_spots").upsert(
        {
          user_id: userId,
          restaurant_id: restaurantId,
          saved_at: savedAt,
        },
        {
          onConflict: "user_id,restaurant_id",
        },
      );

      try {
        await awardXpEvent({
          eventType: "saved_spot",
          sourceKey: `saved_spot:${restaurantId}`,
          points: XP_REWARDS.saved_spot,
          metadata: { restaurantId, slug, name },
        });
        await refreshUserBadges();
      } catch {}
    }
  }

  return true;
}

export async function clearSaved(): Promise<void> {
  const userId = await getSignedInUserId();
  
  // Clear local fully first
  await AsyncStorage.removeItem(STORAGE_KEY);

  if (userId) {
    // Only then blast remote, explicitly scoped by user
    await supabase.from("user_saved_spots").delete().eq("user_id", userId);
  }
}
