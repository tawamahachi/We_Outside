import AsyncStorage from "@react-native-async-storage/async-storage";
import { Share } from "react-native";
import { ONBOARDING_KEY, USER_PREFS_KEY } from "@/app/onboarding";
import { invalidateCache } from "./restaurants";
import { supabase } from "./supabase";
import { clearRestaurantExclusions } from "./user-settings";

const CACHE_PREFIXES = ["@combos_v1_", "combos_", "@restaurant_list_cache_v1"];

async function removeKeysByPrefix(prefixes: string[]): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const matching = keys.filter((key) =>
    prefixes.some((prefix) => key.startsWith(prefix)),
  );
  if (matching.length > 0) {
    await AsyncStorage.multiRemove(matching);
  }
}

export async function clearTemporaryAppData(): Promise<void> {
  await removeKeysByPrefix(CACHE_PREFIXES);
  invalidateCache();
}

export async function resetAiMemory(): Promise<void> {
  await AsyncStorage.removeItem(USER_PREFS_KEY);
  await clearRestaurantExclusions();
  await clearTemporaryAppData();
  await AsyncStorage.setItem(ONBOARDING_KEY, "true");
}

export async function exportCurrentUserData(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Sign in to export your data.");
  }

  const [
    profile,
    reviews,
    visits,
    transactions,
    savedSpots,
    savedPlans,
    xpEvents,
    badges,
    pushTokens,
  ] = await Promise.all([
    supabase.from("user_public_profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("user_reviews").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("user_visits").select("*").eq("user_id", user.id).order("visit_date", { ascending: false }),
    supabase.from("user_transactions").select("*").eq("user_id", user.id).order("transaction_date", { ascending: false }),
    supabase.from("user_saved_spots").select("*").eq("user_id", user.id).order("saved_at", { ascending: false }),
    supabase.from("saved_plans").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("user_xp_events").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("user_badges").select("*").eq("user_id", user.id).order("awarded_at", { ascending: false }),
    supabase.from("push_tokens").select("*").eq("user_id", user.id).order("updated_at", { ascending: false }),
  ]);

  const payload = {
    exported_at: new Date().toISOString(),
    user: {
      id: user.id,
      email: user.email ?? null,
    },
    profile: profile.data ?? null,
    reviews: reviews.data ?? [],
    visits: visits.data ?? [],
    transactions: transactions.data ?? [],
    saved_spots: savedSpots.data ?? [],
    saved_plans: savedPlans.data ?? [],
    xp_events: xpEvents.data ?? [],
    badges: badges.data ?? [],
    push_tokens: pushTokens.data ?? [],
  };

  return JSON.stringify(payload, null, 2);
}

export async function shareCurrentUserDataExport(): Promise<void> {
  const payload = await exportCurrentUserData();
  await Share.share({
    title: "We Outside Data Export",
    message: payload,
  });
}

export async function deleteCurrentAccount(): Promise<void> {
  const { data, error } = await supabase.functions.invoke("account-center", {
    body: { action: "deleteMyAccount" },
  });

  if (error) {
    throw new Error(error.message ?? "Failed to delete your account.");
  }

  if (data?.error) {
    throw new Error(String(data.error));
  }

  await supabase.auth.signOut();
}
