/**
 * Push notification registration and local notification helpers.
 * Uses expo-notifications for token management.
 * Call registerForPushNotifications() after a successful sign-in.
 */
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import type { Json } from "./database.types";
import { supabase } from "./supabase";

const TOKEN_STORAGE_KEY = "@push_token";

export interface NotifPrefs {
  weeklyPicks: boolean;
  itineraryMatches: boolean;
  specialOffers: boolean;
}

function toPrefsJson(value: NotifPrefs): Json {
  return value as unknown as Json;
}

const DEFAULT_PREFS: NotifPrefs = {
  weeklyPicks: true,
  itineraryMatches: true,
  specialOffers: false,
};

export async function getNotifPrefs(): Promise<NotifPrefs> {
  try {
    const raw = await AsyncStorage.getItem("@notif_prefs");
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return DEFAULT_PREFS;
}

export async function saveNotifPrefs(
  prefs: Partial<NotifPrefs>,
): Promise<void> {
  const current = await getNotifPrefs();
  const next = { ...current, ...prefs };
  await AsyncStorage.setItem("@notif_prefs", JSON.stringify(next));

  // Sync preference flags to Supabase push_tokens row if we have a token
  try {
    const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      await supabase
        .from("push_tokens")
        .update({ prefs: toPrefsJson(next) })
        .eq("token", token);
    }
  } catch {
    /* fail silently */
  }
}

/**
 * Request notification permission, get the Expo Push Token,
 * and upsert it into the push_tokens Supabase table.
 * Safe to call multiple times (idempotent).
 */
export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS === "web") return null;

  try {
    // Lazy import to avoid web bundle issues
    const Notifications = await import("expo-notifications");

    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;

    if (existing !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") return null;

    const projectId =
      Constants.easConfig?.projectId ??
      Constants.expoConfig?.extra?.eas?.projectId;

    const tokenData = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const token = tokenData.data;

    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, token);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return token;

    const prefs = await getNotifPrefs();

    await supabase.from("push_tokens").upsert(
      {
        user_id: user.id,
        token,
        platform: Platform.OS,
        prefs: toPrefsJson(prefs),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "token" },
    );

    return token;
  } catch (err) {
    console.warn("[notifications] registration failed", err);
    return null;
  }
}

/** Check if the device has notification permission currently */
export async function getNotificationPermissionStatus(): Promise<
  "granted" | "denied" | "undetermined"
> {
  if (Platform.OS === "web") return "undetermined";
  try {
    const Notifications = await import("expo-notifications");
    const { status } = await Notifications.getPermissionsAsync();
    return status as "granted" | "denied" | "undetermined";
  } catch {
    return "undetermined";
  }
}
