import type { Database } from "./database.types";
import { supabase } from "./supabase";
import { hasFeature } from "./subscription-tiers";
import { getCurrentUserSubscriptionSnapshot } from "./subscription-access";

type RowLike = {
  hour: number;
  busyness_pct: number;
  source: "reported" | "estimated";
};
type MapRestaurantMetaRow = Pick<
  Database["public"]["Views"]["restaurant_list_view"]["Row"],
  | "id"
  | "name"
  | "slug"
  | "category"
  | "rating"
  | "review_count"
  | "cost_per_person"
  | "created_at"
  | "about"
>;
type MapLocationRow = Database["public"]["Views"]["map_locations_view"]["Row"];

export type OccupancyLevel = "quiet" | "steady" | "busy" | "packed" | "unknown";

export interface PopularityHour {
  hour: number;
  busynessPct: number;
  source: "reported" | "estimated";
}

export interface RestaurantPopularity {
  locationId: string;
  locationTitle: string;
  currentBusyness: number | null;
  currentLabel: string;
  currentLevel: OccupancyLevel;
  bestHour: number | null;
  bestTimeLabel: string | null;
  source: "reported" | "estimated" | "none";
  isOpenNow: boolean | null;
  hours: PopularityHour[];
  isLimitedPreview: boolean;
}

export interface PopularityMapSpot {
  id: string;
  locationId: string;
  restaurantName: string;
  slug: string;
  title: string;
  latitude: number;
  longitude: number;
  category: string;
  priceLevel: string;
  rating: number;
  costPerPerson: number;
  createdAt: string;
  currentBusyness: number | null;
  currentLabel: string;
  currentLevel: OccupancyLevel;
  bestTimeLabel: string | null;
  source: "reported" | "estimated" | "none";
  isOpenNow: boolean | null;
  dietaryTags: string[];
  isLimitedPreview: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function gaussian(
  hour: number,
  peak: number,
  intensity: number,
  spread: number,
): number {
  return intensity * Math.exp(-((hour - peak) ** 2) / (2 * spread * spread));
}

function getCurrentDayOfWeek(now = new Date()): number {
  const day = now.getDay();
  return day === 0 ? 6 : day - 1;
}

function getCurrentHour(now = new Date()): number {
  return now.getHours();
}

function getCurrentMinutes(now = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}

function parseClockMinutes(value: string): number | null {
  const cleaned = value
    .replace(/\u202f/g, " ")
    .trim()
    .toUpperCase();
  if (!cleaned) return null;
  if (cleaned.includes("24 HOURS")) return 0;

  const match = cleaned.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!match) return null;

  let hour = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  const meridiem = match[3]?.toUpperCase();

  if (meridiem === "AM" && hour === 12) hour = 0;
  if (meridiem === "PM" && hour < 12) hour += 12;

  return hour * 60 + minutes;
}

function parseTimeRanges(
  timeRanges: string[] | null | undefined,
): Array<[number, number]> {
  if (!timeRanges?.length) return [];

  const parsed: Array<[number, number]> = [];
  for (const raw of timeRanges) {
    const normalized = raw.trim();
    if (!normalized) continue;
    if (/24\s*hours/i.test(normalized)) {
      parsed.push([0, 24 * 60]);
      continue;
    }

    const parts = normalized.split(/\s*(?:–|—|-|to)\s*/i);
    if (parts.length < 2) continue;

    const start = parseClockMinutes(parts[0]);
    const end = parseClockMinutes(parts[1]);
    if (start == null || end == null) continue;
    parsed.push([start, end]);
  }

  return parsed;
}

function isOpenNowFromRanges(
  timeRanges: string[] | null | undefined,
  now = new Date(),
): boolean | null {
  const ranges = parseTimeRanges(timeRanges);
  if (!ranges.length) return null;

  const nowMinutes = getCurrentMinutes(now);
  return ranges.some(([start, end]) => {
    if (start === 0 && end === 24 * 60) return true;
    if (end >= start) return nowMinutes >= start && nowMinutes <= end;
    return nowMinutes >= start || nowMinutes <= end;
  });
}

function isHourInsideRanges(
  hour: number,
  timeRanges: string[] | null | undefined,
): boolean {
  const ranges = parseTimeRanges(timeRanges);
  if (!ranges.length) return true;

  const slotStart = hour * 60;
  const slotEnd = slotStart + 60;

  return ranges.some(([start, end]) => {
    if (start === 0 && end === 24 * 60) return true;
    if (end >= start) {
      return slotEnd > start && slotStart < end;
    }
    return slotStart >= start || slotEnd <= end;
  });
}

function formatHourWindow(hour: number): string {
  const start = new Date();
  start.setHours(hour, 0, 0, 0);
  const end = new Date();
  end.setHours((hour + 1) % 24, 0, 0, 0);
  const fmt = (value: Date) =>
    value
      .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
      .replace(":00", "");
  return `${fmt(start)}-${fmt(end)}`;
}

function getOccupancyLevel(busynessPct: number | null): OccupancyLevel {
  if (busynessPct == null) return "unknown";
  if (busynessPct < 25) return "quiet";
  if (busynessPct < 50) return "steady";
  if (busynessPct < 75) return "busy";
  return "packed";
}

function getOccupancyLabel(busynessPct: number | null): string {
  const level = getOccupancyLevel(busynessPct);
  switch (level) {
    case "quiet":
      return "Quiet now";
    case "steady":
      return "Steady now";
    case "busy":
      return "Busy now";
    case "packed":
      return "Packed now";
    default:
      return "Live pulse pending";
  }
}

function deriveDietaryTags(
  name: string,
  category: string | null,
  about: unknown,
): string[] {
  const text =
    `${name} ${category ?? ""} ${JSON.stringify(about ?? "")}`.toLowerCase();
  const tags = new Set<string>();

  if (/veg|vegan|plant.?based|vegetarian|salad|healthy/.test(text))
    tags.add("Vegetarian");
  if (/halal|muslim/.test(text)) tags.add("Halal");
  if (/gluten.?free|gf /.test(text)) tags.add("Gluten-free");

  return Array.from(tags);
}

function buildEstimatedPattern(params: {
  category: string | null;
  rating: number;
  reviewCount: number;
}): RowLike[] {
  const category = (params.category ?? "").toLowerCase();
  const reviewBoost = clamp(params.reviewCount / 8, 0, 18);
  const ratingBoost = clamp(params.rating * 4, 8, 22);

  return Array.from({ length: 24 }, (_, hour) => {
    let score = 4 + reviewBoost + ratingBoost * 0.35;

    score += gaussian(
      hour,
      category.includes("cafe") ? 9 : 13,
      category.includes("cafe") ? 34 : 28,
      2.1,
    );
    score += gaussian(
      hour,
      19,
      category.includes("bar") || category.includes("lounge") ? 50 : 44,
      2.5,
    );

    if (
      category.includes("bar") ||
      category.includes("lounge") ||
      category.includes("pub")
    ) {
      score += gaussian(hour, 22, 34, 2.1);
    }

    if (
      category.includes("breakfast") ||
      category.includes("coffee") ||
      category.includes("bakery")
    ) {
      score += gaussian(hour, 8, 18, 1.8);
    }

    if (hour < 6) score *= 0.18;
    if (hour >= 23)
      score *=
        category.includes("bar") || category.includes("lounge") ? 0.9 : 0.4;

    return {
      hour,
      busyness_pct: clamp(Math.round(score), 0, 100),
      source: "estimated",
    };
  });
}

function mergePattern(
  reportedRows:
    | Array<{ hour: number; busyness_pct: number }>
    | null
    | undefined,
  estimateRows: RowLike[],
): RowLike[] {
  const merged = new Map<number, RowLike>();

  for (const row of estimateRows) {
    merged.set(row.hour, row);
  }

  for (const row of reportedRows ?? []) {
    merged.set(row.hour, {
      hour: row.hour,
      busyness_pct: clamp(row.busyness_pct ?? 0, 0, 100),
      source: "reported",
    });
  }

  return Array.from(merged.values()).sort((a, b) => a.hour - b.hour);
}

function pickBestHour(
  pattern: RowLike[],
  timeRanges: string[] | null | undefined,
): number | null {
  const candidates = pattern.filter((row) =>
    isHourInsideRanges(row.hour, timeRanges),
  );
  if (!candidates.length) return null;

  candidates.sort((a, b) => {
    const deltaA = Math.abs(a.busyness_pct - 38);
    const deltaB = Math.abs(b.busyness_pct - 38);
    if (deltaA !== deltaB) return deltaA - deltaB;
    return a.hour - b.hour;
  });

  return candidates[0]?.hour ?? null;
}

function toPopularityHours(rows: RowLike[]): PopularityHour[] {
  return rows.map((row) => ({
    hour: row.hour,
    busynessPct: row.busyness_pct,
    source: row.source,
  }));
}

export async function getRestaurantPopularity(
  restaurantId: string,
): Promise<RestaurantPopularity | null> {
  const subscription = await getCurrentUserSubscriptionSnapshot().catch(
    () => null,
  );
  const hasFullLivePulse = hasFeature(
    subscription?.tier ?? "explorer",
    "live_pulse_full",
  );
  const dayOfWeek = getCurrentDayOfWeek();
  const hour = getCurrentHour();

  const { data: location, error: locationError } = await supabase
    .from("locations")
    .select("id, title, category, review_count, review_rating")
    .eq("restaurant_id", restaurantId)
    .order("review_count", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();

  if (locationError || !location) {
    return null;
  }

  const [{ data: openHours }, { data: popularTimes }] = await Promise.all([
    supabase
      .from("open_hours")
      .select("time_ranges")
      .eq("location_id", location.id)
      .eq("day_of_week", dayOfWeek)
      .maybeSingle(),
    supabase
      .from("popular_times")
      .select("hour, busyness_pct")
      .eq("location_id", location.id)
      .eq("day_of_week", dayOfWeek),
  ]);

  const estimated = buildEstimatedPattern({
    category: location.category,
    rating: Number(location.review_rating ?? 4),
    reviewCount: Number(location.review_count ?? 0),
  });
  const merged = mergePattern(
    popularTimes?.map((row) => ({
      hour: row.hour,
      busyness_pct: row.busyness_pct ?? 0,
    })) ?? null,
    estimated,
  );
  const current = merged.find((row) => row.hour === hour) ?? null;
  const bestHour = pickBestHour(merged, openHours?.time_ranges ?? null);
  const source = popularTimes?.length ? "reported" : "estimated";

  return {
    locationId: location.id,
    locationTitle: location.title ?? "Primary location",
    currentBusyness: current?.busyness_pct ?? null,
    currentLabel: getOccupancyLabel(current?.busyness_pct ?? null),
    currentLevel: getOccupancyLevel(current?.busyness_pct ?? null),
    bestHour: hasFullLivePulse ? bestHour : null,
    bestTimeLabel:
      hasFullLivePulse && bestHour != null ? formatHourWindow(bestHour) : null,
    source,
    isOpenNow: isOpenNowFromRanges(openHours?.time_ranges ?? null),
    hours: hasFullLivePulse ? toPopularityHours(merged) : [],
    isLimitedPreview: !hasFullLivePulse,
  };
}

export async function getMapPopularitySnapshot(): Promise<PopularityMapSpot[]> {
  const subscription = await getCurrentUserSubscriptionSnapshot().catch(
    () => null,
  );
  const hasFullLivePulse = hasFeature(
    subscription?.tier ?? "explorer",
    "live_pulse_full",
  );
  const dayOfWeek = getCurrentDayOfWeek();
  const hour = getCurrentHour();

  const [
    { data: restaurants },
    { data: locations },
    { data: openHours },
    { data: popularTimes },
  ] = await Promise.all([
    supabase
      .from("restaurant_list_view")
      .select(
        "id, name, slug, category, rating, review_count, cost_per_person, created_at, about",
      ),
    supabase.from("map_locations_view").select("*"),
    supabase
      .from("open_hours")
      .select("location_id, time_ranges")
      .eq("day_of_week", dayOfWeek),
    supabase
      .from("popular_times")
      .select("location_id, hour, busyness_pct")
      .eq("day_of_week", dayOfWeek),
  ]);

  const restaurantMeta = new Map<string, MapRestaurantMetaRow>();
  for (const row of restaurants ?? []) {
    if (row.slug) restaurantMeta.set(row.slug, row);
  }

  const openHoursByLocation = new Map<string, string[]>();
  for (const row of openHours ?? []) {
    openHoursByLocation.set(row.location_id, row.time_ranges ?? []);
  }

  const popularByLocation = new Map<
    string,
    { hour: number; busyness_pct: number }[]
  >();
  for (const row of popularTimes ?? []) {
    const bucket = popularByLocation.get(row.location_id) ?? [];
    bucket.push({ hour: row.hour, busyness_pct: row.busyness_pct ?? 0 });
    popularByLocation.set(row.location_id, bucket);
  }

  return (locations ?? []).map((location: MapLocationRow) => {
    const meta = restaurantMeta.get(location.slug ?? "");
    const ranges = openHoursByLocation.get(location.id ?? "") ?? null;
    const reportedRows = popularByLocation.get(location.id ?? "") ?? [];
    const estimated = buildEstimatedPattern({
      category: meta?.category ?? location.category,
      rating: Number(location.review_rating ?? meta?.rating ?? 4),
      reviewCount: Number(meta?.review_count ?? 0),
    });
    const merged = mergePattern(reportedRows, estimated);
    const current = merged.find((row) => row.hour === hour) ?? null;
    const bestHour = pickBestHour(merged, ranges);

    return {
      id: location.id ?? "",
      locationId: location.id ?? "",
      restaurantName: location.title ?? location.restaurant_name ?? "",
      slug: location.slug ?? "",
      title: location.title ?? location.restaurant_name ?? "",
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
      category: location.category ?? meta?.category ?? "Restaurant",
      priceLevel: location.price_level ?? "$$",
      rating: Number(location.review_rating ?? meta?.rating ?? 4),
      costPerPerson: Number(meta?.cost_per_person ?? 15),
      createdAt: meta?.created_at ?? new Date().toISOString(),
      currentBusyness: current?.busyness_pct ?? null,
      currentLabel: getOccupancyLabel(current?.busyness_pct ?? null),
      currentLevel: getOccupancyLevel(current?.busyness_pct ?? null),
      bestTimeLabel:
        hasFullLivePulse && bestHour != null ? formatHourWindow(bestHour) : null,
      source: reportedRows.length ? "reported" : "estimated",
      isOpenNow: isOpenNowFromRanges(ranges),
      dietaryTags: deriveDietaryTags(
        location.restaurant_name ?? location.title ?? "",
        meta?.category ?? location.category,
        meta?.about,
      ),
      isLimitedPreview: !hasFullLivePulse,
    } satisfies PopularityMapSpot;
  });
}

export async function upsertPopularTime(params: {
  locationId: string;
  dayOfWeek: number;
  hour: number;
  busynessPct: number;
}): Promise<void> {
  const { error } = await supabase.rpc("submit_popularity_report", {
    location_id_input: params.locationId,
    day_of_week_input: params.dayOfWeek,
    hour_input: params.hour,
    busyness_pct_input: clamp(Math.round(params.busynessPct), 0, 100),
  });

  if (error) {
    throw new Error(error.message ?? "Failed to save popularity.");
  }
}

export function occupancyColor(level: OccupancyLevel): string {
  switch (level) {
    case "quiet":
      return "#34d399";
    case "steady":
      return "#fbbf24";
    case "busy":
      return "#fb923c";
    case "packed":
      return "#f87171";
    default:
      return "#94a3b8";
  }
}
