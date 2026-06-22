import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { Platform } from "react-native";
import { USER_PREFS_KEY, type UserPrefs } from "@/app/onboarding";
import {
  getAllRestaurants,
  getDistanceKm,
  getMapLocations,
} from "./restaurants";
import { supabase } from "./supabase";

export interface ConciergeOption {
  title: string;
  summary: string;
  budget: number;
  vibe: string;
  location: string;
  cuisine: string;
  people: number;
  stops: number;
  transport: string;
  reason: string;
}

export interface ConciergeResponse {
  reply: string;
  follow_up: string[];
  options: ConciergeOption[];
  source: "ai" | "fallback";
}

type LatLng = {
  latitude: number;
  longitude: number;
};

async function getCurrentCoords(): Promise<LatLng | null> {
  if (Platform.OS === "web") {
    if (typeof navigator === "undefined" || !navigator.geolocation) return null;

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) =>
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 5000 },
      );
    });
  }

  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") return null;

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Highest,
  });

  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  };
}

function defaultPrefs(): UserPrefs {
  return {
    vibes: ["COZY"],
    budget: 50,
    people: 2,
  };
}

export async function loadStoredPrefs(): Promise<UserPrefs> {
  const raw = await AsyncStorage.getItem(USER_PREFS_KEY);
  if (!raw) return defaultPrefs();

  try {
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    return {
      vibes: parsed.vibes?.length ? parsed.vibes : ["COZY"],
      budget: parsed.budget ?? 50,
      people: parsed.people ?? 2,
    };
  } catch {
    return defaultPrefs();
  }
}

export function getTimeLabel(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 11) return "morning";
  if (hour < 16) return "afternoon";
  if (hour < 21) return "evening";
  return "late night";
}

function chooseVibe(vibes: string[], timeLabel: string): string {
  if (vibes.length === 0) {
    return timeLabel === "evening" ? "ROMANTIC" : "COZY";
  }

  const mapped = vibes.map((value) => value.toUpperCase());

  if (timeLabel === "late night") {
    return (
      mapped.find((value) =>
        ["LIVELY", "CHAOTIC", "HIDDEN GEM"].includes(value),
      ) ?? mapped[0]
    );
  }

  if (timeLabel === "evening") {
    return (
      mapped.find((value) =>
        ["ROMANTIC", "LIVELY", "UPSCALE"].includes(value),
      ) ?? mapped[0]
    );
  }

  if (timeLabel === "afternoon") {
    return (
      mapped.find((value) => ["OUTDOOR", "COZY", "FAMILY"].includes(value)) ??
      mapped[0]
    );
  }

  return (
    mapped.find((value) => ["COZY", "QUICK GRAB", "OUTDOOR"].includes(value)) ??
    mapped[0]
  );
}

function extractBudget(message: string): number | null {
  const match =
    message.match(/\$(\d{1,4})/) ??
    message.match(/\b(\d{1,4})\s*(?:usd|dollars|bucks)\b/i);
  return match ? Number(match[1]) : null;
}

function extractPeople(message: string): number | null {
  if (/\bduo\b/i.test(message)) return 2;
  if (/\bsolo\b/i.test(message)) return 1;
  if (/\bcrew\b/i.test(message)) return 4;

  const match = message.match(
    /\b(\d+)\s*(?:people|friends|friend|guys|girls|person|persons)\b/i,
  );
  return match ? Math.max(1, Number(match[1])) : null;
}

function extractLocation(message: string): string | null {
  const match = message.match(/\b(?:in|around|near)\s+([a-z][a-z\s'-]{2,30})/i);
  return match ? match[1].trim() : null;
}

function extractCuisine(message: string): string {
  if (/\bspicy|peri|peri peri|hot|chilli|chili\b/i.test(message))
    return "Spicy";
  if (/\bindian\b/i.test(message)) return "Indian";
  if (/\bthai\b/i.test(message)) return "Thai";
  if (/\bjapanese|sushi|ramen\b/i.test(message)) return "Japanese";
  if (/\bcoffee|brunch\b/i.test(message)) return "Cafe";
  return "";
}

function extractVibe(message: string, fallback: string): string {
  if (/\bromantic|date\b/i.test(message)) return "ROMANTIC";
  if (/\bvibey|lively|music|fun|party\b/i.test(message)) return "LIVELY";
  if (/\bquiet|calm|cozy|chill\b/i.test(message)) return "COZY";
  if (/\boutdoor|garden|patio\b/i.test(message)) return "OUTDOOR";
  if (/\bbudget|cheap|affordable\b/i.test(message)) return "QUICK GRAB";
  return fallback;
}

async function buildVenueSnapshot(limit = 18): Promise<string> {
  const { data } = await supabase
    .from("restaurant_list_view")
    .select("name, location, category, rating, review_count, tags")
    .order("review_count", { ascending: false })
    .limit(limit);

  if (!data?.length) return "No venue context available.";

  return data
    .map((venue: any) => {
      const tags = Array.isArray(venue.tags) && venue.tags.length
        ? ` [${(venue.tags as string[]).slice(0, 3).join(", ")}]`
        : "";
      return `${venue.name} | ${venue.location} | ${venue.category} | ${venue.rating ?? "N/A"}★${tags}`;
    })
    .join("\n");
}

export async function inferCurrentArea(): Promise<string> {
  const coords = await getCurrentCoords().catch(() => null);
  if (!coords) return "";

  const [restaurants, mapLocations] = await Promise.all([
    getAllRestaurants().catch(() => []),
    getMapLocations().catch(() => []),
  ]);

  if (!restaurants.length || !mapLocations.length) return "";

  const locationBySlug = new Map(
    restaurants.map((restaurant) => [restaurant.slug, restaurant.location]),
  );

  const nearest = [...mapLocations].sort((a, b) => {
    const distanceA = getDistanceKm(
      coords.latitude,
      coords.longitude,
      a.lat,
      a.lng,
    );
    const distanceB = getDistanceKm(
      coords.latitude,
      coords.longitude,
      b.lat,
      b.lng,
    );
    return distanceA - distanceB;
  })[0];

  return (nearest && locationBySlug.get(nearest.slug)) ?? "";
}

function fallbackConciergeResponse(
  message: string,
  prefs: UserPrefs,
  area: string,
): ConciergeResponse {
  const timeLabel = getTimeLabel();
  const baseBudget = extractBudget(message) ?? prefs.budget ?? 50;
  const people = extractPeople(message) ?? prefs.people ?? 2;
  const location = (extractLocation(message) ?? area) || "Harare";
  const vibe = extractVibe(message, chooseVibe(prefs.vibes, timeLabel));
  const cuisine = extractCuisine(message);

  const options: ConciergeOption[] = [
    {
      title: "Heat + energy",
      summary: `Keep it lively near ${location} with a spicy-first route that still respects the budget.`,
      budget: baseBudget,
      vibe,
      location,
      cuisine: cuisine || "Indian, Thai",
      people,
      stops: timeLabel === "late night" ? 2 : 3,
      transport: "Own car",
      reason: `Built from your ${timeLabel} timing, ${people}-person group size, and the spicy/vibey cues in your message.`,
    },
    {
      title: "Balanced local circuit",
      summary: `A steadier ${timeLabel} option with strong value per person and a little more breathing room.`,
      budget: Math.max(20, Math.round(baseBudget * 0.85)),
      vibe: vibe === "LIVELY" ? "COZY" : vibe,
      location,
      cuisine: cuisine || "Any",
      people,
      stops: 2,
      transport: "Own car",
      reason:
        "This one softens the spend and keeps the route simpler if the group wants fewer handoffs.",
    },
    {
      title: "Wildcard move",
      summary: `A higher-variance route for when the group wants a stronger vibe shift instead of the safest pick.`,
      budget: Math.round(baseBudget * 1.05),
      vibe: timeLabel === "evening" ? "UPSCALE" : "HIDDEN GEM",
      location,
      cuisine: cuisine || "Fusion",
      people,
      stops: 3,
      transport: "Ride share",
      reason:
        "This is the stretch option: a bit more intent, a bit more drama, still inside a realistic spend band.",
    },
  ];

  return {
    reply: `You’re aiming for ${timeLabel} plans around ${location || "Harare"} with about $${baseBudget} for ${people} ${people === 1 ? "person" : "people"}. I mapped that into three routes with different risk levels.`,
    follow_up: [
      "Make it more date-night",
      "Keep it under $20 per person",
      "Shift this closer to Avondale or Borrowdale",
    ],
    options,
    source: "fallback",
  };
}

function normalizeResponse(raw: any): ConciergeResponse | null {
  if (
    !raw ||
    typeof raw !== "object" ||
    !Array.isArray(raw.options) ||
    raw.options.length === 0
  ) {
    return null;
  }

  return {
    reply: String(raw.reply ?? "Here are a few moves worth considering."),
    follow_up: Array.isArray(raw.follow_up)
      ? raw.follow_up.slice(0, 3).map((item: unknown) => String(item))
      : [],
    options: raw.options.slice(0, 3).map((option: any, index: number) => ({
      title: String(option.title ?? `Option ${index + 1}`),
      summary: String(option.summary ?? ""),
      budget: Number(option.budget ?? 50),
      vibe: String(option.vibe ?? "COZY"),
      location: String(option.location ?? "Harare"),
      cuisine: String(option.cuisine ?? ""),
      people: Math.max(1, Number(option.people ?? 2)),
      stops: Math.max(1, Number(option.stops ?? 2)),
      transport: String(option.transport ?? "Own car"),
      reason: String(option.reason ?? ""),
    })),
    source: "ai",
  };
}

export async function runConciergeChat(
  message: string,
): Promise<ConciergeResponse> {
  const prefs = await loadStoredPrefs();
  const area = await inferCurrentArea().catch(() => "");
  const venueContext = await buildVenueSnapshot().catch(
    () => "No venue context available.",
  );

  const { data, error } = await supabase.functions.invoke("curate-vibe", {
    body: {
      action: "conciergeChat",
      message,
      preferences: prefs,
      locationHint: area || null,
      timeContext: getTimeLabel(),
      venueContext,
    },
  });

  if (error) {
    return fallbackConciergeResponse(message, prefs, area);
  }

  const normalized = normalizeResponse(data?.data);
  return normalized ?? fallbackConciergeResponse(message, prefs, area);
}

export function buildPlanParamsFromConciergeOption(option: ConciergeOption) {
  return {
    budget: String(option.budget),
    vibe: option.vibe.toLowerCase(),
    location: option.location,
    transport: option.transport,
    people: String(option.people),
    stops: String(option.stops),
    cuisine: option.cuisine.toLowerCase(),
  };
}

export async function buildSurprisePlanParams() {
  const prefs = await loadStoredPrefs();
  const timeLabel = getTimeLabel();
  const area = await inferCurrentArea().catch(() => "");
  const vibe = chooseVibe(prefs.vibes, timeLabel);

  return {
    budget: String(prefs.budget ?? 50),
    vibe: vibe.toLowerCase(),
    location: area,
    transport: timeLabel === "late night" ? "Ride share" : "Own car",
    people: String(prefs.people ?? 2),
    stops: String(timeLabel === "morning" ? 2 : 3),
    cuisine: "",
  };
}
