import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import { Platform } from "react-native";

const POSTHOG_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY ?? "";
const POSTHOG_HOST = (process.env.EXPO_PUBLIC_POSTHOG_HOST ?? "https://app.posthog.com").replace(/\/+$/, "");
const DISTINCT_ID_KEY = "@analytics_distinct_id_v1";
const AUTH_ID_KEY = "@analytics_auth_id_v1";

type EventProps = Record<string, unknown>;

let warnedMissingKey = false;

function analyticsEnabled(): boolean {
  if (POSTHOG_KEY) return true;

  if (!warnedMissingKey) {
    warnedMissingKey = true;
    console.warn("[analytics] EXPO_PUBLIC_POSTHOG_KEY is not set; analytics is disabled.");
  }
  return false;
}

async function getAnonymousDistinctId(): Promise<string> {
  const cached = await AsyncStorage.getItem(DISTINCT_ID_KEY);
  if (cached) return cached;

  const next = Crypto.randomUUID();
  await AsyncStorage.setItem(DISTINCT_ID_KEY, next);
  return next;
}

async function getCurrentDistinctId(): Promise<string> {
  const authId = await AsyncStorage.getItem(AUTH_ID_KEY);
  if (authId) return authId;
  return getAnonymousDistinctId();
}

async function posthogCapture(event: string, properties: EventProps = {}): Promise<void> {
  if (!analyticsEnabled()) return;

  const distinctId = await getCurrentDistinctId();

  await fetch(`${POSTHOG_HOST}/capture/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: POSTHOG_KEY,
      event,
      distinct_id: distinctId,
      properties: {
        distinct_id: distinctId,
        platform: Platform.OS,
        app_version: Constants.expoConfig?.version ?? "unknown",
        ...properties,
      },
    }),
  }).catch(() => {});
}

export async function trackEvent(event: string, properties: EventProps = {}): Promise<void> {
  await posthogCapture(event, properties);
}

export async function trackScreen(screenName: string, properties: EventProps = {}): Promise<void> {
  await posthogCapture("screen_view", {
    screen_name: screenName,
    ...properties,
  });
}

export async function trackError(error: Error | string, properties: EventProps = {}): Promise<void> {
  const message = typeof error === "string" ? error : error.message;
  await posthogCapture("app_error", {
    message,
    ...properties,
  });
}

export async function identifyAnalyticsUser(
  userId: string,
  traits: EventProps = {},
): Promise<void> {
  await AsyncStorage.setItem(AUTH_ID_KEY, userId);
  await posthogCapture("user_identified", {
    user_id: userId,
    ...traits,
  });
}

export async function resetAnalyticsUser(): Promise<void> {
  await AsyncStorage.removeItem(AUTH_ID_KEY);
}
