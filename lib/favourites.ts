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
  const { data, error } = await (supabase as any)
    .from("restaurants")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();

  if (error || !data) return null;
  return data.id as string;
}

async function getRemoteSaved(userId: string): Promise<SavedEntry[]> {
  const { data, error } = await (supabase as any)
    .from("user_saved_spots")
    .select("saved_at, restaurants!inner(slug, name)")
    .eq("user_id", userId)
    .order("saved_at", { ascending: false });

  if (error || !data) return [];

  return data.map((row: any) => ({
    slug: row.restaurants.slug,
    name: row.restaurants.name,
    savedAt: row.saved_at,
  }));
}

export async function syncLocalSavedToRemote(): Promise<void> {
  const userId = await getSignedInUserId();
  if (!userId) return;

  const local = await loadLocalAll();
  const entries = Object.values(local);
  if (entries.length === 0) return;

  const { data: restaurants } = await (supabase as any)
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
    .filter(Boolean);

  if (payload.length > 0) {
    await (supabase as any)
      .from("user_saved_spots")
      .upsert(payload, {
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

  const restaurantId = await getRestaurantIdBySlug(slug);
  if (!restaurantId) return false;

  const { data, error } = await (supabase as any)
    .from("user_saved_spots")
    .select("id")
    .eq("user_id", userId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  return !error && !!data;
}

export async function toggleSave(slug: string, name: string): Promise<boolean> {
  const local = await loadLocalAll();
  const userId = await getSignedInUserId();

  if (slug in local) {
    delete local[slug];
    await saveLocalAll(local);
    trackEvent("saved_spot_removed", { slug, name }).catch(() => {});

    if (userId) {
      const restaurantId = await getRestaurantIdBySlug(slug);
      if (restaurantId) {
        await (supabase as any)
          .from("user_saved_spots")
          .delete()
          .eq("user_id", userId)
          .eq("restaurant_id", restaurantId);
      }
    }

    return false;
  }

  const savedAt = new Date().toISOString();
  local[slug] = { slug, name, savedAt };
  await saveLocalAll(local);
  trackEvent("saved_spot_added", { slug, name }).catch(() => {});

  if (userId) {
    const restaurantId = await getRestaurantIdBySlug(slug);
    if (restaurantId) {
      await (supabase as any).from("user_saved_spots").upsert(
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
  await AsyncStorage.removeItem(STORAGE_KEY);

  const userId = await getSignedInUserId();
  if (userId) {
    await (supabase as any)
      .from("user_saved_spots")
      .delete()
      .eq("user_id", userId);
  }
}
