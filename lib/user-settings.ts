import AsyncStorage from "@react-native-async-storage/async-storage";

const RESTAURANT_EXCLUSIONS_KEY = "@restaurant_exclusions_v1";
const CALENDAR_SYNC_KEY = "@calendar_sync_enabled_v1";
const PARTNER_LOYALTY_WAITLIST_KEY = "@partner_loyalty_waitlist_v1";

async function readStringArray(key: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((value) => String(value)).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

async function writeStringArray(key: string, values: string[]): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(values));
}

export async function getExcludedRestaurantSlugs(): Promise<string[]> {
  return readStringArray(RESTAURANT_EXCLUSIONS_KEY);
}

export async function isRestaurantExcluded(slug: string): Promise<boolean> {
  const values = await getExcludedRestaurantSlugs();
  return values.includes(slug);
}

export async function setRestaurantExcluded(
  slug: string,
  excluded: boolean,
): Promise<void> {
  const current = new Set(await getExcludedRestaurantSlugs());
  if (excluded) {
    current.add(slug);
  } else {
    current.delete(slug);
  }
  await writeStringArray(RESTAURANT_EXCLUSIONS_KEY, Array.from(current));
}

export async function clearRestaurantExclusions(): Promise<void> {
  await AsyncStorage.removeItem(RESTAURANT_EXCLUSIONS_KEY);
}

export async function getCalendarSyncEnabled(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(CALENDAR_SYNC_KEY);
  return raw === "true";
}

export async function setCalendarSyncEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(CALENDAR_SYNC_KEY, enabled ? "true" : "false");
}

export async function getPartnerLoyaltyWaitlistEnabled(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(PARTNER_LOYALTY_WAITLIST_KEY);
  return raw === "true";
}

export async function setPartnerLoyaltyWaitlistEnabled(
  enabled: boolean,
): Promise<void> {
  await AsyncStorage.setItem(
    PARTNER_LOYALTY_WAITLIST_KEY,
    enabled ? "true" : "false",
  );
}
