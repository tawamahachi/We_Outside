/**
 * Central data layer — queries Supabase Postgres.
 *
 * All list / detail / map functions are async and return Promises.
 * Consumers should `await` inside useEffect or similar.
 *
 * Falls back to the bundled JSON when Supabase env vars are missing
 * (local dev without a project) so the app never hard-crashes.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Database } from "./database.types";
import {
  DEFAULT_CITY_NAME,
  DEFAULT_MAP_REGION,
  hasValidCoordinates,
} from "./location-config";
import { getExcludedRestaurantSlugs } from "./user-settings";
import { supabase } from "./supabase";
import {
  classifyActivities,
  classifyCuisines,
  cuisineToCountry,
} from "./venue-tags";
import type { MealItem, MealOption } from "./plan-types";
import { matchVenueRows, searchVenuesByIntent } from "./venue-search";

type RestaurantRow = Database["public"]["Tables"]["restaurants"]["Row"];
type LocationRow = Database["public"]["Tables"]["locations"]["Row"];
type MenuCategoryRow = Database["public"]["Tables"]["menu_categories"]["Row"];
type MenuItemRow = Database["public"]["Tables"]["menu_items"]["Row"];
type RestaurantListViewRow =
  Database["public"]["Views"]["restaurant_list_view"]["Row"];
type MapLocationViewRow =
  Database["public"]["Views"]["map_locations_view"]["Row"];

const _warnedRestaurantPaths = new Set<string>();

function warnRestaurantsOnce(
  key: string,
  message: string,
  detail?: string,
): void {
  if (_warnedRestaurantPaths.has(key)) return;
  _warnedRestaurantPaths.add(key);
  console.warn(message, detail);
}

// ─── App-facing types (unchanged — every consumer imports these) ─────────────

export interface RestaurantListItem {
  id: string;
  name: string;
  slug: string;
  location: string;
  description: string;
  rating: number;
  priceLevel: string;
  image: string;
  trending: boolean;
  estimatedTaxi: number;
  costPerPerson: number;
  vibes: string[];
  /** Canonical cuisine keys (e.g. "indian", "thai") — stored tags or runtime-derived. */
  cuisines: string[];
  /** Activity keys this venue offers (e.g. "bowling", "live music"). */
  activities: string[];
  /** Country of origin derived from cuisines (e.g. "India"); "Zimbabwe" by default. */
  country: string;
  /** Number of priced menu items — 0 for pure activity venues. */
  menuItemCount: number;
}

export interface MenuItem {
  name: string;
  price: number;
  description: string;
  type: string;
  image: string;
}

export interface LocationDetail {
  title: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  openHours: string | null;
  rating: number | null;
  reviewCount: number | null;
  category: string | null;
  website: string | null;
  thumbnail: string | null;
  googleMapsLink: string | null;
}

export interface RestaurantDetail {
  id: string;
  name: string;
  slug: string;
  location: string;
  address: string;
  lat: number | null;
  lng: number | null;
  rating: number;
  reviews: string;
  priceLevel: string;
  vibe: string;
  vibeDescription: string;
  image: string;
  images: string[];
  costPerPerson: number;
  estimatedTaxi: number;
  openHours: string;
  vibes: string[];
  trending: boolean;
  menu: MenuItem[];
  menuFull: { category: string; items: string[]; notes?: string[] }[];
  locations: LocationDetail[];
  about: Array<{
    id?: string;
    name?: string;
    options?: Array<{ name: string; enabled: boolean }>;
  }> | null;
}

export interface MapLocation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  type: string;
  price: string;
  slug: string;
}

// ─── Utility (sync — no DB needed) ──────────────────────────────────────────

/**
 * Haversine distance between two lat/lng points in kilometres.
 */
export function getDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

type AboutSection = {
  id?: string;
  name?: string;
  options?: Array<{ name: string; enabled: boolean }>;
};

type LocationImage = {
  url?: string;
};

function asAboutArray(raw: unknown): AboutSection[] | null {
  if (!raw || !Array.isArray(raw)) return null;
  return raw as AboutSection[];
}

/** Flatten enabled `about` amenity labels into one signal string for tagging. */
function aboutSignalText(about: AboutSection[] | null): string {
  if (!about) return "";
  const parts: string[] = [];
  for (const section of about) {
    if (section.name) parts.push(section.name);
    for (const opt of section.options ?? []) {
      if (opt.enabled && opt.name) parts.push(opt.name);
    }
  }
  return parts.join(" ");
}

function asLocationImages(raw: unknown): string[] {
  if (!raw || !Array.isArray(raw)) return [];

  const urls = new Set<string>();
  for (const entry of raw as Array<string | LocationImage>) {
    if (typeof entry === "string" && entry) urls.add(entry);
    if (typeof entry === "object" && entry?.url) urls.add(entry.url);
  }
  return Array.from(urls);
}

// ── Pre-compiled regexes (created once at module load) ────────────────────────
const RE_ZIM = /zimbabwe|zimbo|sadza|gava|garwe|nyama|mopane|matemba|bota/;
const RE_AFRO = /afro.?fusion|fusion|modern african|contemporary african/;
const RE_PORT =
  /portugu|mozambi|piri.?piri|nandos|paula|coimbra|espetada|churrasqueira/;
const RE_BRAAI = /braai|shisa.?nyama|mereki|zindoga|chisa|nyama choma/;
const RE_SUSHI = /sushi|teppanyaki|japanese|ramen|noodle|sake/;
const RE_STEAK = /steakhouse|steak house|smokehouse|butcher|churrasco/;
const RE_GREEK = /mediterr|greek|gyros?|souvlaki|hummus|village greek|tavern/;
const RE_INDIAN = /indian|curry|masala|tandoor|biryani|bollywood/;
const RE_THAI = /thai|pad thai|green curry|tom yum/;
const RE_CHINESE = /chinese|dim sum|wok|peking|canton|dragon/;
const RE_GARDEN = /garden|amanzi|queen of hearts|outdoor|grounds/;
const RE_OPENAIR =
  /open.?air|al.?fresco|alfresco|rooftop|terrace|veranda|patio/;
const RE_FINE = /fine.?dining|victoria 22|la fontaine|upscale|haute cuisine/;
const RE_PUB = /pub|jam tree|tin roof|sports bar|grill bar/;
const RE_LIVEMUSIC =
  /live.?music|live.?band|entertainment|jazz|music venue|nightclub/;
const RE_VEGAN =
  /vegan|vegetarian|plant.?based|rupal|organic|healthy|spice lounge/;
const RE_HALAL = /halal|muslim|islamic|ridgeview|belvedere/;
const RE_HEALTH =
  /organic|organikks|health.?food|wholefoods|superfood|salad bar/;
const RE_BIZ = /business|corporate|lunch special|cbd|newlands|boardroom/;
const RE_SAMLEVY = /sam.?levy|borrowdale/;
const RE_ARUNDEL = /arundel|mount.?pleasant|mt.?pleasant/;
const RE_AVONDALE = /avondale|belgravia/;
const RE_HIGHLAND = /highland.?park|chisipite/;
const RE_NEWLANDS = /newlands|eastlea/;
const RE_FAMILY_I = /kids|play.?area|child|family.?friendly|spur/;
const RE_DATE_I = /romantic|intimate|date night|couple/;
const RE_QUICK_I =
  /fast.?food|takeaway|take.?away|street.?food|quick.?bite|snack/;

/** Derive vibe tags from category, about data, and restaurant name */
function deriveVibes(
  category: string | null,
  about: AboutSection[] | null,
  name: string,
): string[] {
  const vibes: Set<string> = new Set();
  const lowerName = name.toLowerCase();
  const cat = (category ?? "").toLowerCase();
  const combined = `${lowerName} ${cat}`;

  // ── Core vibe ───────────────────────────────────────────────────────────────
  if (cat.includes("bar") || cat.includes("pub") || cat.includes("lounge"))
    vibes.add("lively");
  if (cat.includes("café") || cat.includes("cafe") || cat.includes("coffee"))
    vibes.add("cozy");
  if (cat.includes("fast food") || cat.includes("delivery"))
    vibes.add("casual");
  if (cat.includes("fine dining")) {
    vibes.add("romantic");
    vibes.add("fine dining");
  }
  if (cat.includes("family")) vibes.add("family");
  if (cat.includes("hotel") || cat.includes("resort")) vibes.add("upscale");

  if (lowerName.includes("spur") || lowerName.includes("nando"))
    vibes.add("family");
  if (
    lowerName.includes("cafe") ||
    lowerName.includes("café") ||
    lowerName.includes("coffee")
  )
    vibes.add("cozy");
  if (
    lowerName.includes("lounge") ||
    lowerName.includes("bar") ||
    lowerName.includes("club")
  )
    vibes.add("lively");
  if (
    lowerName.includes("grill") ||
    lowerName.includes("steak") ||
    lowerName.includes("bbq")
  ) {
    vibes.add("casual");
    vibes.add("steakhouse");
  }
  if (lowerName.includes("garden") || lowerName.includes("terrace")) {
    vibes.add("outdoor");
    vibes.add("garden setting");
  }

  // ── 🌍 Cuisine & Specialty ─────────────────────────────────────────────────
  if (RE_ZIM.test(combined)) vibes.add("traditional zimbabwean");
  if (RE_AFRO.test(combined)) vibes.add("afro-fusion");
  if (RE_PORT.test(combined)) vibes.add("portuguese / mozambican");
  if (RE_BRAAI.test(combined)) vibes.add("braai / shisa nyama");
  if (RE_SUSHI.test(combined)) vibes.add("sushi & japanese");
  if (RE_STEAK.test(combined)) vibes.add("steakhouse");
  if (RE_GREEK.test(combined)) vibes.add("mediterranean / greek");
  if (RE_INDIAN.test(combined)) vibes.add("indian");
  if (RE_THAI.test(combined)) vibes.add("thai");
  if (RE_CHINESE.test(combined)) vibes.add("chinese");

  // ── 🏛️ Vibe & Setting ──────────────────────────────────────────────────────
  if (RE_GARDEN.test(combined)) vibes.add("garden setting");
  if (RE_OPENAIR.test(combined)) vibes.add("open air");
  if (RE_FINE.test(combined)) vibes.add("fine dining");
  if (RE_PUB.test(combined)) vibes.add("pub & grill");
  if (RE_LIVEMUSIC.test(combined)) vibes.add("live music");

  // ── 🥗 Lifestyle & Diet ─────────────────────────────────────────────────────
  if (RE_VEGAN.test(combined)) vibes.add("vegetarian / vegan friendly");
  if (RE_HALAL.test(combined)) vibes.add("halal");
  if (RE_HEALTH.test(combined)) vibes.add("health food");
  if (RE_BIZ.test(combined)) vibes.add("business lunch");

  // ── 📍 Neighborhood Hubs ───────────────────────────────────────────────────
  if (RE_SAMLEVY.test(combined)) vibes.add("sam levy's village");
  if (RE_ARUNDEL.test(combined)) vibes.add("arundel / mt pleasant");
  if (RE_AVONDALE.test(combined)) vibes.add("avondale / belgravia");
  if (RE_HIGHLAND.test(combined)) vibes.add("highland park / chisipite");
  if (RE_NEWLANDS.test(combined)) vibes.add("newlands / eastlea");

  // ── 💡 Intent / Vibe Filter ────────────────────────────────────────────────
  if (vibes.has("family") || RE_FAMILY_I.test(combined))
    vibes.add("family outing");
  if (
    vibes.has("romantic") ||
    vibes.has("fine dining") ||
    vibes.has("garden setting") ||
    RE_DATE_I.test(combined)
  )
    vibes.add("date night");
  if (vibes.has("casual") || RE_QUICK_I.test(combined)) vibes.add("quick bite");

  // About-section enrichment ────────────────────────────────────────────────
  if (about) {
    for (const section of about) {
      for (const opt of section.options ?? []) {
        const n = opt.name.toLowerCase();
        if (opt.enabled) {
          if (n.includes("dine-in")) vibes.add("cozy");
          if (
            n.includes("outdoor") ||
            n.includes("rooftop") ||
            n.includes("terrace")
          ) {
            vibes.add("outdoor");
            vibes.add("open air");
          }
          if (
            n.includes("live") ||
            n.includes("music") ||
            n.includes("entertainment")
          ) {
            vibes.add("lively");
            vibes.add("live music");
          }
          if (n.includes("romantic") || n.includes("intimate")) {
            vibes.add("romantic");
            vibes.add("date night");
          }
          if (
            n.includes("family") ||
            n.includes("kids") ||
            n.includes("child")
          ) {
            vibes.add("family");
            vibes.add("family outing");
          }
          if (n.includes("vegan") || n.includes("vegetarian"))
            vibes.add("vegetarian / vegan friendly");
          if (n.includes("halal")) vibes.add("halal");
          if (n.includes("organic") || n.includes("health"))
            vibes.add("health food");
          if (n.includes("garden") || n.includes("garden setting"))
            vibes.add("garden setting");
        }
      }
    }
  }

  if (vibes.size === 0) vibes.add("casual");
  return Array.from(vibes);
}

function formatReviewCount(count: number | null): string {
  if (!count) return "No reviews";
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k reviews`;
  return `${count} reviews`;
}

// App logo used wherever a venue has no real photo (no more random stock images).
export const VENUE_LOGO = require("../assets/icon.png");

/** expo-image source for a venue image: the real URL if present, the app logo otherwise. */
export function venueImageSource(image?: string | null): { uri: string } | number {
  const trimmed = typeof image === "string" ? image.trim() : "";
  return trimmed && trimmed !== "null" ? { uri: trimmed } : VENUE_LOGO;
}

// ─── In-memory cache (avoids repeated network calls per render) ─────────────

let _listCache: RestaurantListItem[] | null = null;
let _listCacheTime = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const LIST_CACHE_KEY = "@restaurant_list_cache_v5";

function cacheValid(): boolean {
  return _listCache !== null && Date.now() - _listCacheTime < CACHE_TTL;
}

function filterExcludedRestaurants(
  rows: RestaurantListItem[],
  excludedSlugs: Set<string>,
): RestaurantListItem[] {
  if (excludedSlugs.size === 0) return rows;
  return rows.filter((row) => !excludedSlugs.has(row.slug));
}

function estimateTaxiUsd(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): number {
  if (!hasValidCoordinates(latitude, longitude)) return 6;

  const km = getDistanceKm(
    DEFAULT_MAP_REGION.latitude,
    DEFAULT_MAP_REGION.longitude,
    latitude,
    longitude!,
  );
  return Math.max(3, Math.min(22, Math.round(2.5 + km * 0.85)));
}

async function readPersistedRestaurantList(): Promise<
  RestaurantListItem[] | null
> {
  try {
    const raw = await AsyncStorage.getItem(LIST_CACHE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as {
      ts?: number;
      data?: RestaurantListItem[];
    };

    if (
      !parsed?.ts ||
      !Array.isArray(parsed.data) ||
      Date.now() - parsed.ts >= CACHE_TTL
    ) {
      return null;
    }

    _listCacheTime = parsed.ts;
    _listCache = parsed.data;
    return parsed.data;
  } catch {
    return null;
  }
}

async function persistRestaurantList(
  rows: RestaurantListItem[],
): Promise<void> {
  await AsyncStorage.setItem(
    LIST_CACHE_KEY,
    JSON.stringify({ ts: Date.now(), data: rows }),
  );
}

/** Force-clear the cache (e.g. after a submission is approved) */
export function invalidateCache(): void {
  _listCache = null;
  _listCacheTime = 0;
}

// ─── Public API ──────────────────────────────────────────────────────────────

/** Get the flat list for the home page / listing. Now async. */
/**
 * Map a list-view row to a RestaurantListItem, attaching cuisine/activity/
 * country tags. Prefers stored tags (from the backfilled columns exposed on the
 * view); falls back to the shared runtime classifier so the planner works even
 * before the backfill has run.
 */
function mapListRow(r: RestaurantListViewRow): RestaurantListItem {
  const about = asAboutArray(r.about);
  const stored = r as RestaurantListViewRow & {
    cuisines?: string[] | null;
    activities?: string[] | null;
    country?: string | null;
    vibes?: string[] | null;
  };
  // Prefer admin-tagged / backfilled vibes — the queryable, hand-correctable
  // source the planner matches on — and fall back to the runtime heuristic only
  // when a venue has none stored. Mirrors the cuisines/activities preference
  // below; without this, admin vibe edits would be silently ignored.
  const vibes =
    Array.isArray(stored.vibes) && stored.vibes.length
      ? stored.vibes
      : deriveVibes(r.category, about, r.name ?? "");
  const cuisines =
    Array.isArray(stored.cuisines) && stored.cuisines.length
      ? stored.cuisines
      : classifyCuisines(r.name, r.category);
  const activities =
    Array.isArray(stored.activities) && stored.activities.length
      ? stored.activities
      : classifyActivities(r.name, r.category, aboutSignalText(about));
  const country =
    typeof stored.country === "string" && stored.country
      ? stored.country
      : cuisineToCountry(cuisines);

  return {
    id: r.id ?? "",
    name: r.name ?? "",
    slug: r.slug ?? "",
    location: r.location ?? DEFAULT_CITY_NAME,
    description: r.category ?? "Restaurant",
    rating: r.rating ?? 4.0,
    priceLevel: r.price_level ?? "$$",
    image:
      r.image && typeof r.image === "string" && r.image.trim() && r.image.trim() !== "null"
        ? r.image.trim()
        : "",
    trending: r.trending ?? false,
    estimatedTaxi: estimateTaxiUsd(r.latitude, r.longitude),
    costPerPerson: r.cost_per_person ?? 15,
    vibes,
    cuisines,
    activities,
    country,
    menuItemCount: Number(r.menu_item_count || 0),
  };
}

export async function getAllRestaurants(
  options: { includeExcluded?: boolean; includeMenuless?: boolean } = {},
): Promise<RestaurantListItem[]> {
  const excludedSlugs = options.includeExcluded
    ? new Set<string>()
    : new Set(await getExcludedRestaurantSlugs());

  // The planner's activity stops need menu-less venues too. This pool is not
  // cached (used occasionally) and skips the menu_item_count > 0 filter.
  if (options.includeMenuless) {
    const { data, error } = await supabase
      .from("restaurant_list_view")
      .select("*")
      .order("trending", { ascending: false });
    if (error || !data) {
      return filterExcludedRestaurants(_listCache ?? [], excludedSlugs);
    }
    const items = (data as RestaurantListViewRow[]).map(mapListRow);
    return filterExcludedRestaurants(items, excludedSlugs);
  }

  if (cacheValid()) {
    return filterExcludedRestaurants(_listCache!, excludedSlugs);
  }

  const persisted = await readPersistedRestaurantList();
  if (persisted) {
    return filterExcludedRestaurants(persisted, excludedSlugs);
  }

  const { data, error } = await supabase
    .from("restaurant_list_view")
    .select("*")
    .order("trending", { ascending: false });

  if (error || !data) {
    warnRestaurantsOnce(
      "list-query-failed",
      "[restaurants] list query failed, returning cache or []",
      error?.message,
    );
    return filterExcludedRestaurants(
      _listCache ?? persisted ?? [],
      excludedSlugs,
    );
  }

  _listCache = data
    .filter((r: RestaurantListViewRow) => Number(r.menu_item_count || 0) > 0)
    .map(mapListRow);
  _listCacheTime = Date.now();
  await persistRestaurantList(_listCache ?? []).catch(() => {});
  return filterExcludedRestaurants(_listCache ?? [], excludedSlugs);
}

/** Get detailed data for a single restaurant by slug. Now async. */
export async function getRestaurantBySlug(
  slug: string,
): Promise<RestaurantDetail | null> {
  // 1. Fetch restaurant row. Hidden venues (is_active = false) are exempted by an
  //    admin, so a direct/deep-link visit must behave as "not found".
  // `is_active` is added in 20260629000000 and not yet in the generated types,
  // so cast the column key (the admin screens use the same untyped access).
  const { data: rest, error: restErr } = await supabase
    .from("restaurants")
    .select("*")
    .eq("slug", slug)
    .eq("is_active" as any, true)
    .single();

  if (restErr || !rest) return null;

  // 2. Fetch locations for this restaurant (hidden branches are excluded).
  const { data: locs } = await supabase
    .from("locations")
    .select("*")
    .eq("restaurant_id", rest.id)
    .eq("is_active" as any, true)
    .order("review_count", { ascending: false });

  // 3. Fetch menu categories + items
  const { data: cats } = await supabase
    .from("menu_categories")
    .select("id, name, sort_order, source")
    .eq("restaurant_id", rest.id)
    .order("sort_order");

  const { data: items } = await supabase
    .from("menu_items")
    .select("name, price, description, item_type, category_id")
    .eq("restaurant_id", rest.id);

  // 4. Fetch open_hours for the primary location
  const primaryLoc = locs?.[0] ?? null;
  let openHoursStr = "Hours not available";

  if (primaryLoc) {
    const { data: hours } = await supabase
      .from("open_hours")
      .select("day_of_week, time_ranges")
      .eq("location_id", primaryLoc.id);

    if (hours && hours.length > 0) {
      const dayNames = [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
      ];
      const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;
      const todayRow = hours.find((h) => h.day_of_week === todayIdx);
      if (todayRow && todayRow.time_ranges?.length) {
        openHoursStr = `Today: ${todayRow.time_ranges.join(", ")}`;
      } else {
        const first = hours.sort((a, b) => a.day_of_week - b.day_of_week)[0];
        openHoursStr = `${dayNames[first.day_of_week]}: ${first.time_ranges?.join(", ") ?? ""}`;
      }
    }
  }

  // 5. Build menu arrays
  const catMap = new Map<string, { name: string; items: string[] }>();
  for (const c of cats ?? []) {
    catMap.set(c.id, { name: c.name, items: [] });
  }

  const menu: MenuItem[] = [];
  let menuIdx = 0;
  for (const item of items ?? []) {
    const cat = catMap.get(item.category_id);
    const catName = cat?.name ?? "Other";

    // Push display-friendly line into menuFull
    const line = item.price ? `${item.name} $${item.price}` : item.name;
    cat?.items.push(line);

    menu.push({
      name: item.name,
      price: item.price ?? 0,
      description: item.description || "",
      type: item.item_type ?? "main",
      image: "",
    });
  }

  const menuFull = Array.from(catMap.values()).map((c) => ({
    category: c.name,
    items: c.items,
  }));

  // 6. Build locations list
  const locations: LocationDetail[] = (locs ?? []).map((loc: LocationRow) => ({
    title: loc.title ?? "",
    address: loc.address ?? "",
    lat: loc.latitude,
    lng: loc.longitude,
    phone: loc.phone,
    openHours: null, // filled lazily per-location if needed
    rating: loc.review_rating,
    reviewCount: loc.review_count,
    category: loc.category,
    website: loc.website,
    thumbnail: loc.thumbnail,
    googleMapsLink: loc.google_maps_link,
  }));

  const imageSet = new Set<string>();
  for (const loc of locs ?? []) {
    if (loc.thumbnail) imageSet.add(loc.thumbnail as string);
    for (const extra of asLocationImages(loc.images)) {
      imageSet.add(extra);
    }
  }
  const images = Array.from(imageSet);

  const aboutData = asAboutArray(primaryLoc?.about);
  // Prefer admin-tagged / backfilled vibes; fall back to the runtime heuristic.
  const storedVibes = (rest as { vibes?: string[] | null }).vibes;
  const vibes =
    Array.isArray(storedVibes) && storedVibes.length
      ? storedVibes
      : deriveVibes(primaryLoc?.category ?? null, aboutData, rest.name);

  // Compute cost_per_person from menu prices
  const prices = (items ?? [])
    .filter((item) => item.price != null && item.price > 0)
    .map((item) => item.price as number);
  prices.sort((a, b) => a - b);
  let costPerPerson = 15;
  if (prices.length > 0) {
    const lo = Math.floor(prices.length * 0.25);
    const hi = Math.ceil(prices.length * 0.75);
    const mid = prices.slice(lo, hi);
    if (mid.length > 0) {
      const avg = mid.reduce((sum, price) => sum + price, 0) / mid.length;
      costPerPerson = avg <= 5 ? Math.round(avg * 2) : Math.round(avg);
    }
  }

  const latitude = primaryLoc?.latitude ?? null;
  const longitude = primaryLoc?.longitude ?? null;

  return {
    id: rest.id,
    name: rest.name,
    slug: rest.slug,
    location: primaryLoc?.address ?? primaryLoc?.title ?? DEFAULT_CITY_NAME,
    address: primaryLoc?.address ?? "",
    lat: latitude,
    lng: longitude,
    rating: primaryLoc?.review_rating ?? 4.0,
    reviews: formatReviewCount(primaryLoc?.review_count ?? null),
    priceLevel: costPerPerson <= 8 ? "$" : costPerPerson <= 15 ? "$$" : "$$$",
    vibe: vibes[0] ?? "casual",
    vibeDescription: `A ${vibes.join(" & ")} spot in ${DEFAULT_CITY_NAME}`,
    image: (primaryLoc?.thumbnail && typeof primaryLoc.thumbnail === 'string' && primaryLoc.thumbnail.trim() && primaryLoc.thumbnail.trim() !== 'null') ? primaryLoc.thumbnail.trim() : "",
    images,
    costPerPerson,
    estimatedTaxi: estimateTaxiUsd(latitude, longitude),
    openHours: openHoursStr,
    vibes,
    trending: (primaryLoc?.review_count ?? 0) > 100,
    menu,
    menuFull,
    locations,
    about: aboutData,
  };
}

/** Get all locations with coordinates for the interactive map. Now async. */
export async function getMapLocations(): Promise<MapLocation[]> {
  const excludedSlugs = new Set(await getExcludedRestaurantSlugs());
  // First get valid menus directly from the list view since map view lacks the count
  const { data: menuCounts, error: countErr } = await supabase
    .from("restaurant_list_view")
    .select("slug, menu_item_count");

  const { data, error } = await supabase.from("map_locations_view").select("*");

  if (countErr || error || !data || !menuCounts) {
    warnRestaurantsOnce(
      "map-query-failed",
      "[restaurants] map query failed",
      error?.message ?? countErr?.message,
    );
    return [];
  }

  // Find IDs that have menus
  const validRestaurantSlugs = new Set(
    menuCounts
      .filter((row) => Number(row.menu_item_count || 0) > 0)
      .map((row) => row.slug),
  );

  return data
    .filter(
      (row: MapLocationViewRow) =>
        row.latitude != null &&
        row.longitude != null &&
        validRestaurantSlugs.has(row.slug) &&
        !excludedSlugs.has(row.slug ?? ""),
    )
    .map((row: MapLocationViewRow) => ({
      id: row.id ?? "",
      name: row.title ?? row.restaurant_name ?? "",
      lat: row.latitude ?? 0,
      lng: row.longitude ?? 0,
      type: row.category ?? "Restaurant",
      price: row.price_level ?? "$$",
      slug: row.slug ?? "",
    }));
}

// ─── Date Plan Types & Logic ──────────────────────────────────────────────────

export interface PlanMenuItem {
  name: string;
  price: number;
  type: string;
}

export interface MealSet {
  label: string;
  items: PlanMenuItem[];
  total: number;
}

export interface PlanStop {
  stopNumber: number;
  role: "cafe" | "lunch" | "dinner" | "drinks" | "dessert";
  roleLabel: string;
  restaurant: RestaurantListItem;
  mealSets: MealSet[];
}

const STOP_DEFS: Array<{
  role: PlanStop["role"];
  label: string;
  budgetPct: number;
}> = [
  { role: "cafe", label: "☕ Café & Starters", budgetPct: 0.15 },
  { role: "lunch", label: "🥗 Light Bites", budgetPct: 0.2 },
  { role: "dinner", label: "🍽️ Main Dinner", budgetPct: 0.3 },
  { role: "drinks", label: "🍹 Drinks & Vibes", budgetPct: 0.15 },
  { role: "dessert", label: "🍰 Dessert Spot", budgetPct: 0.2 },
];

const SET_LABELS = ["Set A", "Set B", "Set C"];

/** Fetch priced menu items for a restaurant from Supabase */
async function getMenuItemsForPlan(
  restaurantId: string,
): Promise<PlanMenuItem[]> {
  const { data } = await supabase
    .from("menu_items")
    .select("name, price, item_type")
    .eq("restaurant_id", restaurantId)
    .gt("price", 0);

  if (!data) return [];
  return data.map((item) => ({
    name: item.name,
    price: item.price ?? 0,
    type: item.item_type ?? "main",
  }));
}

// ─── Variety helpers ─────────────────────────────────────────────────────────
// The planner is otherwise fully deterministic: identical inputs produced the
// identical top-ranked venues and the identical menu combos on every prompt —
// so a fresh "plan my night" always opened with the same spots and the same
// meals. These helpers inject controlled randomness so each prompt feels fresh
// while still honouring the ranking (relevance) and per-stop budgets. Pass a
// custom `rng` (e.g. a seeded generator) in tests for reproducibility.

/** How many of the top-ranked venues are eligible to be sampled for a stop. */
const TOP_SAMPLE_WINDOW = 6;

/** Fisher–Yates copy — never mutates the input. */
function shuffled<T>(arr: T[], rng: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Pick an index into a score-sorted list, biased toward the front so the best
 * matches still surface most often but every prompt varies. Linear decay across
 * the top `TOP_SAMPLE_WINDOW`: the #1 spot is `window`× as likely as the last
 * one in the window; venues past the window are never picked (relevance floor).
 */
function weightedTopIndex(count: number, rng: () => number): number {
  if (count <= 1) return 0;
  const window = Math.min(count, TOP_SAMPLE_WINDOW);
  const totalWeight = (window * (window + 1)) / 2; // window + (window-1) + … + 1
  let r = rng() * totalWeight;
  for (let i = 0; i < window; i++) {
    r -= window - i;
    if (r < 0) return i;
  }
  return 0;
}

/**
 * Build a single balanced meal combo.
 * 1 main + 1 starter/side + 1 drink, fitting within stopBudget.
 *
 * Each candidate pool is shuffled so the combo isn't the same fixed pick every
 * time the same venue recurs — the price/budget constraints still apply.
 */
function buildMealCombo(
  allItems: PlanMenuItem[],
  stopBudget: number,
  exclude: Set<string>,
  rng: () => number = Math.random,
): PlanMenuItem[] | null {
  const mains = shuffled(
    allItems.filter((i) => i.type === "main" && !exclude.has(i.name)),
    rng,
  );
  const starters = shuffled(
    allItems.filter(
      (i) => (i.type === "starter" || i.type === "side") && !exclude.has(i.name),
    ),
    rng,
  );
  const drinks = shuffled(
    allItems.filter((i) => i.type === "drink" && !exclude.has(i.name)),
    rng,
  );
  const desserts = shuffled(
    allItems.filter((i) => i.type === "dessert" && !exclude.has(i.name)),
    rng,
  );
  const food = allItems.filter(
    (i) => i.type !== "drink" && !exclude.has(i.name),
  );

  let mainPick: PlanMenuItem | null = null;
  for (const m of mains) {
    if (m.price <= stopBudget) {
      mainPick = m;
      break;
    }
  }
  if (!mainPick) {
    const sorted = [...food].sort((a, b) => b.price - a.price);
    mainPick = sorted.length > 0 ? sorted[0] : null;
  }
  if (!mainPick) return null;

  const combo: PlanMenuItem[] = [mainPick];

  const sideOptions = starters.filter((s) => s.name !== mainPick!.name);
  let sidePick: PlanMenuItem | null =
    sideOptions.find(
      (s) => s.price <= Math.max(stopBudget - mainPick!.price, 5),
    ) ?? null;
  if (!sidePick)
    sidePick = desserts.find((d) => d.name !== mainPick!.name) ?? null;
  if (!sidePick)
    sidePick =
      mains.find((m) => m.name !== mainPick!.name && !exclude.has(m.name)) ??
      null;
  if (sidePick) combo.push(sidePick);

  const drinkBudget = stopBudget - combo.reduce((s, i) => s + i.price, 0);
  const drinkPick =
    drinks.find((d) => d.price <= Math.max(drinkBudget, 5)) ?? null;
  if (drinkPick) combo.push(drinkPick);

  return combo.length >= 2 ? combo : null;
}

/**
 * Builds a curated date plan with up to 5 stops.
 * Now async — queries Supabase for restaurants and menu items.
 */
export async function getPlanStops(
  budget: number,
  vibe: string,
): Promise<PlanStop[]> {
  let pool = await getAllRestaurants();
  if (vibe) {
    const vibePool = pool.filter((r) => r.vibes.includes(vibe));
    if (vibePool.length >= 5) pool = vibePool;
  }
  pool.sort((a, b) => b.rating - a.rating);

  const chosen: string[] = [];
  const stops: PlanStop[] = [];

  for (const def of STOP_DEFS) {
    const stopBudget = Math.round(budget * def.budgetPct);

    let restaurant: RestaurantListItem | null = null;
    const withinBudget = pool.filter(
      (r) =>
        r.costPerPerson <= Math.max(stopBudget, 10) && !chosen.includes(r.id),
    );
    restaurant =
      withinBudget[0] ?? pool.find((r) => !chosen.includes(r.id)) ?? null;
    if (!restaurant) continue;
    chosen.push(restaurant.id);

    const allItems = await getMenuItemsForPlan(restaurant.id);
    const sets: MealSet[] = [];
    const usedItems = new Set<string>();

    for (let s = 0; s < 3; s++) {
      const combo = buildMealCombo(allItems, stopBudget, usedItems);
      if (!combo) break;
      for (const it of combo) usedItems.add(it.name); // track every dish, not just the main
      sets.push({
        label: SET_LABELS[s],
        items: combo,
        total: combo.reduce((sum, i) => sum + i.price, 0),
      });
    }

    stops.push({
      stopNumber: stops.length + 1,
      role: def.role,
      roleLabel: def.label,
      restaurant,
      mealSets: sets,
    });
  }

  return stops;
}

// ─── AI Itinerary Selection (deterministic venue picker) ─────────────────────
// Code picks the venues — matched by cuisine/country + vibe + activity + budget,
// de-duplicated across all 3 plan options, with over-budget flagged — then the
// AI only writes meal combos + copy (see lib/ai-planner.ts). Reuses the same
// budget split, dedup tracker and combo builder as getPlanStops().

export type ItineraryVariant = "balanced" | "experience" | "budget";

export interface ItineraryStopPlan {
  role: PlanStop["role"] | "activity";
  roleLabel: string;
  /** Per-person budget allotted to this stop. */
  stopBudget: number;
  restaurant: RestaurantListItem;
  isActivity: boolean;
  /** Priced menu items (empty for a pure activity venue). */
  menuItems: PlanMenuItem[];
  /** Deterministic combos with is_extra already computed (AI-failure fallback). */
  fallbackMealOptions: MealOption[];
  /** Always false — venues are never reused across plans. Kept for API stability. */
  reused: boolean;
}

export interface ItineraryPlanSkeleton {
  variant: ItineraryVariant;
  title: string;
  tagline: string;
  stops: ItineraryStopPlan[];
}

export interface ItineraryCriteria {
  /** Per-person budget for the whole night. */
  budget: number;
  vibe?: string;
  cuisines?: string[];
  activities?: string[];
  people?: number;
  stops?: number;
  /** Venue names (lowercased) already shown to the user — excluded from this round. */
  excludedVenueNames?: string[];
  /** Suburb/area hint (e.g. "Borrowdale") — used to prefer nearby venues. */
  location?: string;
  /** Exact venue names to use (bypasses normal selection — used by concierge drill-down). */
  pinnedVenueNames?: string[];
}

const ACTIVITY_EMOJI: Record<string, string> = {
  movies: "🎬",
  bowling: "🎳",
  park: "🌳",
  painting: "🎨",
  "roller skating": "⛸️",
  "live music": "🎵",
};

const VARIANT_COPY: Record<ItineraryVariant, { title: string; tagline: string }> = {
  balanced: { title: "The Balanced Night", tagline: "A bit of everything, kept on budget." },
  experience: { title: "The Experience", tagline: "Lean into the standout spots." },
  budget: { title: "Budget-Smart", tagline: "Maximum vibes, minimum spend." },
};

/** Batch-fetch priced menu items for several restaurants at once. */
async function getMenuItemsForRestaurants(
  ids: string[],
): Promise<Map<string, PlanMenuItem[]>> {
  const out = new Map<string, PlanMenuItem[]>();
  if (ids.length === 0) return out;
  const { data } = await supabase
    .from("menu_items")
    .select("restaurant_id, name, price, item_type")
    .in("restaurant_id", ids)
    .gt("price", 0);
  for (const item of data ?? []) {
    const bucket = out.get(item.restaurant_id) ?? [];
    bucket.push({ name: item.name, price: item.price ?? 0, type: item.item_type ?? "main" });
    out.set(item.restaurant_id, bucket);
  }
  return out;
}

/** Convert a priced combo into a MealOption, flagging items that spill over budget. */
export function toMealOption(
  combo: PlanMenuItem[],
  stopBudget: number,
  label: string,
): MealOption {
  let cumulative = 0;
  const items: MealItem[] = combo.map((it) => {
    cumulative += it.price;
    return { dish: it.name, price: it.price, is_extra: cumulative > stopBudget };
  });
  return {
    combo_name: label,
    items,
    combo_total: combo.reduce((s, i) => s + i.price, 0),
  };
}

/**
 * Build up to 3 combos for a stop. Every dish is unique across the sets when the
 * menu is large enough; on a small menu it falls back to combos that at least use
 * a main course not yet used at this stop, so the sets never become identical.
 */
export function buildStopCombos(
  items: PlanMenuItem[],
  stopBudget: number,
  usedItems: Set<string>,
  rng: () => number = Math.random,
): MealOption[] {
  const out: MealOption[] = [];
  const usedMains = new Set<string>(); // within-stop floor for the small-menu fallback
  for (let s = 0; s < 3; s++) {
    // Prefer a combo that repeats no dish at all; if the menu is too small for
    // that, accept one that at least uses a main we haven't used here yet.
    let combo = buildMealCombo(items, stopBudget, usedItems, rng);
    if (!combo) combo = buildMealCombo(items, stopBudget, usedMains, rng);
    if (!combo) break;
    if (combo[0]) usedMains.add(combo[0].name);
    for (const it of combo) usedItems.add(it.name); // track EVERY dish, not just the main
    out.push(toMealOption(combo, stopBudget, SET_LABELS[s]));
  }
  return out;
}

/**
 * How far below the best score a venue may still be sampled. Kept below the
 * cuisine-match bonus (100) so randomised variety never crosses a category gap:
 * an on-cuisine spot is never swapped for an off-cuisine one while matches
 * remain. Wide enough that venues differing only by vibe/rating/budget mix in.
 */
const RELEVANCE_BAND = 80;

interface ScoredVenue {
  venue: RestaurantListItem;
  score: number;
}

/** Rank food venues for a stop. Cuisine match is the top signal; variant tunes the rest. */
function rankFoodCandidates(
  pool: RestaurantListItem[],
  opts: {
    vibe: string;
    cuisines: string[];
    stopBudget: number;
    variant: ItineraryVariant;
    chosen: Set<string>;
  },
): ScoredVenue[] {
  const { vibe, cuisines, stopBudget, variant, chosen } = opts;
  const score = (r: RestaurantListItem): number => {
    let s = 0;
    if (cuisines.length && r.cuisines.some((c) => cuisines.includes(c))) s += 100;
    if (vibe && r.vibes.includes(vibe)) s += 40;
    const fits = r.costPerPerson <= stopBudget;
    if (variant === "budget") s += (fits ? 50 : -20) + Math.max(0, 30 - r.costPerPerson);
    else if (variant === "experience") s += r.rating * 8 + (fits ? 10 : 0);
    else s += (fits ? 25 : 0) + r.rating * 4;
    return s + r.rating;
  };
  // Never reuse a venue already placed in another plan/stop — a venue must not
  // appear twice in one generation. When nothing fresh remains the caller skips
  // the stop (and drops the plan if it ends up empty) rather than duplicating.
  return pool
    .filter((r) => !chosen.has(r.id))
    .map((r) => ({ venue: r, score: score(r) }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Sample a venue from the front of a score-sorted list. Eligible venues are
 * those within both `TOP_SAMPLE_WINDOW` positions and `RELEVANCE_BAND` points of
 * the best match — so every prompt varies among comparable spots without ever
 * dropping to an off-cuisine (or otherwise clearly worse) venue.
 */
function sampleRankedVenue(
  ranked: ScoredVenue[],
  rng: () => number,
): RestaurantListItem | undefined {
  if (ranked.length === 0) return undefined;
  const best = ranked[0].score;
  let window = 0;
  while (
    window < ranked.length &&
    window < TOP_SAMPLE_WINDOW &&
    ranked[window].score >= best - RELEVANCE_BAND
  ) {
    window += 1;
  }
  return ranked[weightedTopIndex(window, rng)].venue;
}

export interface RawItineraryStop {
  role: PlanStop["role"] | "activity";
  roleLabel: string;
  stopBudget: number;
  restaurant: RestaurantListItem;
  isActivity: boolean;
  reused: boolean;
}

export interface RawItineraryPlan {
  variant: ItineraryVariant;
  stops: RawItineraryStop[];
}

/**
 * Pure venue assignment for the 3 plan options (no DB). Guarantees no restaurant
 * repeats across all options/stops unless the candidate pool is exhausted.
 * Exported for unit testing; `selectItineraryVenues` wraps it with DB I/O.
 */
export function assignItineraryVenues(
  pool: RestaurantListItem[],
  criteria: ItineraryCriteria,
  rng: () => number = Math.random,
): RawItineraryPlan[] {
  const { budget, vibe = "", cuisines = [], activities = [], stops = 3, excludedVenueNames = [] } = criteria;

  const allFoodVenues = pool.filter((r) => r.menuItemCount > 0);
  if (allFoodVenues.length === 0) return [];

  // Exclude venues seen in prior generations; fall back to the full pool if
  // too few fresh venues remain to fill all 3 variant route slots.
  const excluded = new Set(excludedVenueNames.map((n) => n.trim().toLowerCase()));
  const minNeeded = Math.max(1, Math.min(stops, STOP_DEFS.length)) * 3;
  const freshVenues = excluded.size > 0
    ? allFoodVenues.filter((r) => !excluded.has(r.name.trim().toLowerCase()))
    : allFoodVenues;
  const foodPool = freshVenues.length >= minNeeded ? freshVenues : allFoodVenues;

  const wantActivity = activities.length > 0;
  const activityPool = wantActivity
    ? pool.filter((r) => r.activities.some((a) => activities.includes(a)))
    : [];
  const hasActivityStop = wantActivity && activityPool.length > 0;

  const totalStops = Math.max(1, Math.min(stops, STOP_DEFS.length));
  const foodStopCount = hasActivityStop ? Math.max(1, totalStops - 1) : totalStops;
  const roles = STOP_DEFS.slice(0, foodStopCount);
  const perFoodBudget = Math.max(8, Math.round(budget / Math.max(foodStopCount, 1)));

  const chosen = new Set<string>(); // global dedup across all 3 variants
  const plans: RawItineraryPlan[] = [];

  for (const variant of ["balanced", "experience", "budget"] as ItineraryVariant[]) {
    const stopsForVariant: RawItineraryStop[] = [];

    for (const def of roles) {
      const ranked = rankFoodCandidates(foodPool, {
        vibe,
        cuisines,
        stopBudget: perFoodBudget,
        variant,
        chosen,
      });
      // Sample from the top of the ranked list instead of always taking #1, so
      // repeat prompts surface different (still on-cuisine, on-budget) venues.
      const pick = sampleRankedVenue(ranked, rng);
      if (!pick) continue; // pool exhausted for this variant — skip, never reuse
      chosen.add(pick.id);
      stopsForVariant.push({
        role: def.role,
        roleLabel: def.label,
        stopBudget: perFoodBudget,
        restaurant: pick,
        isActivity: false,
        reused: false,
      });
    }

    if (hasActivityStop) {
      // Fresh activity venues only — no reuse across plans (drop the stop if dry).
      const ranked = activityPool
        .filter((r) => !chosen.has(r.id))
        .sort((a, b) => b.rating - a.rating);
      const pick = ranked.length ? ranked[weightedTopIndex(ranked.length, rng)] : undefined;
      if (pick) {
        chosen.add(pick.id);
        const matched = pick.activities.find((a) => activities.includes(a));
        stopsForVariant.push({
          role: "activity",
          roleLabel: `${ACTIVITY_EMOJI[matched ?? ""] ?? "🎟️"} ${(matched ?? "Activity").toUpperCase()}`,
          stopBudget: Math.round(budget * 0.2),
          restaurant: pick,
          isActivity: true,
          reused: false,
        });
      }
    }

    // Skip a variant that couldn't be filled with fresh venues — better to show
    // fewer distinct plans than a plan that duplicates another's venue.
    if (stopsForVariant.length) plans.push({ variant, stops: stopsForVariant });
  }

  return plans;
}

/**
 * Select venues for 3 distinct plan options, then fetch menus and build combos.
 * Wraps the pure `assignItineraryVenues` with DB I/O.
 *
 * RAG enhancement: when embeddings are available, uses semantic search to
 * pre-filter the venue pool to the most relevant candidates. Falls back to
 * the full pool if RAG fails.
 */
export async function selectItineraryVenues(
  criteria: ItineraryCriteria,
): Promise<ItineraryPlanSkeleton[]> {
  let pool = await getAllRestaurants({ includeMenuless: true });

  // When the concierge has already committed to specific venues, pin them.
  if (criteria.pinnedVenueNames?.length) {
    const pins = criteria.pinnedVenueNames.map((n) => n.trim().toLowerCase());
    const pinned = pool.filter((r) => pins.includes(r.name.trim().toLowerCase()));
    // Fall through to normal selection if none of the pins matched the DB.
    if (pinned.length >= 1) pool = pinned;
  }

  // ── RAG-powered pool filtering ──────────────────────────────────────────────
  // Use semantic search to narrow the pool to the most relevant venues for this
  // plan request. Falls back to the full pool on any failure.
  if (!criteria.pinnedVenueNames?.length) {
    try {
      const queryParts: string[] = [];
      if (criteria.vibe) queryParts.push(criteria.vibe);
      if (criteria.cuisines?.length) queryParts.push(criteria.cuisines.join(" "));
      if (criteria.activities?.length) queryParts.push(criteria.activities.join(" "));
      if (criteria.location && criteria.location.toLowerCase() !== "anywhere") {
        queryParts.push(criteria.location);
      }
      if (criteria.budget) queryParts.push(`$${criteria.budget} per person`);
      queryParts.push("dinner restaurant");

      const searchQuery = queryParts.join(" ").trim();
      if (searchQuery) {
        const excluded = new Set(
          (criteria.excludedVenueNames ?? []).map((n) => n.trim().toLowerCase()),
        );
        // Exclusions are names (not IDs), so filter results rather than pass excludeIds.
        // assignItineraryVenues also excludes downstream; this keeps RAG's 30
        // slots from being wasted on venues that will be dropped anyway.
        const ragResults = (
          await searchVenuesByIntent(searchQuery, { limit: 30, threshold: 0.2 })
        ).filter((r) => !excluded.has(r.restaurantName.trim().toLowerCase()));

        if (ragResults.length >= 6) {
          // Map RAG results back to the full pool items (which have full RestaurantListItem data)
          const ragIds = new Set(ragResults.map((r) => r.restaurantId));
          const ragPool = pool.filter((r) => ragIds.has(r.id));

          // Only use RAG pool if it has enough venues for a meaningful plan
          if (ragPool.length >= 6) {
            pool = ragPool;
          }
        }
      }
    } catch (err) {
      // RAG failed — fall back to the full pool (existing behaviour)
      console.warn("[restaurants] RAG pool filtering failed, using full pool", err);
    }

    // Location fallback: if RAG didn't narrow things, try the old location filter
    if (criteria.location && criteria.location.trim() && criteria.location.toLowerCase() !== "anywhere") {
      const loc = criteria.location.trim().toLowerCase();
      const localPool = pool.filter((r) => r.location.toLowerCase().includes(loc));
      if (localPool.length >= 2) pool = localPool;
    }
  }

  const rawByVariant = assignItineraryVenues(pool, criteria);
  if (rawByVariant.length === 0) return [];

  // ── Batch-fetch menus, then build combos with cross-variant different-dish tracking ──
  const foodIds = Array.from(
    new Set(rawByVariant.flatMap((v) => v.stops.filter((s) => !s.isActivity).map((s) => s.restaurant.id))),
  );
  const menus = await getMenuItemsForRestaurants(foodIds);
  const usedItemsByVenue = new Map<string, Set<string>>();

  return rawByVariant.map(({ variant, stops: rawStops }) => ({
    variant,
    title: VARIANT_COPY[variant].title,
    tagline: VARIANT_COPY[variant].tagline,
    stops: rawStops.map((s): ItineraryStopPlan => {
      // Shuffle the menu so the AI payload (and the deterministic fallback) see a
      // varied item order — a recurring venue then yields different combos too.
      const items = s.isActivity ? [] : shuffled(menus.get(s.restaurant.id) ?? [], Math.random);
      const usedItems = usedItemsByVenue.get(s.restaurant.id) ?? new Set<string>();
      usedItemsByVenue.set(s.restaurant.id, usedItems);
      return {
        ...s,
        menuItems: items,
        fallbackMealOptions: s.isActivity ? [] : buildStopCombos(items, s.stopBudget, usedItems),
      };
    }),
  }));
}

// ─── Browse by Food Category ──────────────────────────────────────────────────

/**
 * Keyword lists for each food category.
 * These are matched case-insensitively against menu item names.
 */
export const FOOD_CATEGORY_KEYWORDS: Record<string, string[]> = {
  pizza:        ["pizza", "margherita", "pepperoni", "quattro stagioni", "calzone", "napoletana"],
  burgers:      ["burger", "smash burger", "beef burger", "chicken burger", "veggie burger", "patty", "cheeseburger"],
  sushi:        ["sushi", "roll", "nigiri", "sashimi", "maki", "temaki", "dragon roll", "california roll"],
  steak:        ["steak", "t-bone", "ribeye", "sirloin", "fillet", "rump", "braai", "churrasco", "espetada"],
  chicken:      ["chicken", "wings", "half chicken", "grilled chicken", "quarter chicken", "peri peri", "nandos", "buffalo wings"],
  salads:       ["salad", "caesar salad", "greek salad", "garden salad", "niçoise", "coleslaw"],
  pasta:        ["pasta", "spaghetti", "penne", "linguine", "carbonara", "bolognese", "fettuccine", "lasagne", "lasagna"],
  wraps:        ["wrap", "sandwich", "sub", "toastie", "panini", "baguette", "pita"],
  desserts:     ["cake", "cheesecake", "ice cream", "gelato", "brownie", "sorbet", "tart", "pudding", "tiramisu", "waffle", "crepe"],
  coffee:       ["coffee", "latte", "cappuccino", "espresso", "americano", "flat white", "mocha", "smoothie", "juice", "milkshake"],
  noodles:      ["noodle", "ramen", "fried rice", "stir fry", "pad thai", "chow mein", "udon", "lo mein", "rice bowl"],
  traditional:  ["sadza", "nyama", "matemba", "muriwo", "mopane", "bota", "pap", "umngqusho", "chakalaka"],
};

export interface FoodCategoryResult {
  restaurantId: string;
  restaurantName: string;
  slug: string;
  location: string;
  image: string;
  rating: number;
  cheapestMatch: number;
  matchingItems: string[];
  fitsBudget: boolean;
}

/**
 * Find restaurants that serve a given food category within the user's budget.
 * Uses RAG semantic search when embeddings are available, falling back to
 * keyword matching.
 *
 * Sorted: budget-fit restaurants first (cheapest item ≤ budget), then by rating desc.
 */
export async function getRestaurantsByFoodCategory(
  category: string,
  budget: number,
): Promise<FoodCategoryResult[]> {
  // ── Try RAG semantic search first ───────────────────────────────────────────
  try {
    // No budget in the query text — similarity can't do arithmetic. Over-budget
    // venues stay included by design (fitsBudget drives the UI sort).
    const venues = await matchVenueRows(`restaurants serving ${category} food`, {
      limit: 30,
      threshold: 0.2,
    });

    if (venues.length > 0) {
      const ids = venues.map((r) => r.restaurant_id);

      // Fetch matching menu items for price data
      const keywords = FOOD_CATEGORY_KEYWORDS[category.toLowerCase()] ?? [];
      let menuMatches: Map<string, { names: string[]; cheapest: number }> = new Map();

      if (keywords.length > 0) {
        const orFilter = keywords.map((kw) => `name.ilike.%${kw}%`).join(",");
        const { data: items } = await supabase
          .from("menu_items")
          .select("restaurant_id, name, price")
          .or(orFilter)
          .in("restaurant_id", ids)
          .gt("price", 0)
          .order("price", { ascending: true });

        for (const item of items ?? []) {
          const price = item.price ?? 0;
          if (price <= 0) continue;
          const existing = menuMatches.get(item.restaurant_id);
          if (existing) {
            if (price < existing.cheapest) existing.cheapest = price;
            if (existing.names.length < 3) existing.names.push(item.name);
          } else {
            menuMatches.set(item.restaurant_id, { names: [item.name], cheapest: price });
          }
        }
      }

      const results: FoodCategoryResult[] = venues.map((v) => {
        const match = menuMatches.get(v.restaurant_id);
        const img =
          v.image && v.image.trim() && v.image.trim() !== "null"
            ? v.image.trim()
            : "";
        return {
          restaurantId: v.restaurant_id,
          restaurantName: v.restaurant_name,
          slug: v.slug ?? "",
          location: v.location ?? DEFAULT_CITY_NAME,
          image: img,
          rating: v.rating ?? 4.0,
          cheapestMatch: match?.cheapest ?? 0,
          matchingItems: match?.names ?? [],
          fitsBudget: (match?.cheapest ?? Infinity) <= budget,
        };
      });

      results.sort((a, b) => {
        if (a.fitsBudget !== b.fitsBudget) return a.fitsBudget ? -1 : 1;
        return b.rating - a.rating;
      });

      return results.slice(0, 30);
    }
  } catch (err) {
    // RAG failed — fall through to legacy keyword matching
    console.warn("[restaurants] RAG food category search failed, using keywords", err);
  }

  // ── Legacy keyword-based fallback ───────────────────────────────────────────
  const keywords = FOOD_CATEGORY_KEYWORDS[category.toLowerCase()] ?? [];
  if (keywords.length === 0) return [];

  // Build an OR filter: name ilike '%kw1%' or name ilike '%kw2%' ...
  const orFilter = keywords
    .map((kw) => `name.ilike.%${kw}%`)
    .join(",");

  const { data: items, error } = await supabase
    .from("menu_items")
    .select("restaurant_id, name, price")
    .or(orFilter)
    .gt("price", 0)
    .order("price", { ascending: true });

  if (error || !items || items.length === 0) return [];

  // Group matching items by restaurant
  const byRestaurant = new Map<
    string,
    { names: string[]; cheapest: number }
  >();
  for (const item of items) {
    const price = item.price ?? 0;
    if (price <= 0) continue; // skip items with no valid price
    const rid = item.restaurant_id;
    const existing = byRestaurant.get(rid);
    if (existing) {
      if (price < existing.cheapest) existing.cheapest = price;
      if (existing.names.length < 3) existing.names.push(item.name);
    } else {
      byRestaurant.set(rid, { names: [item.name], cheapest: price });
    }
  }

  if (byRestaurant.size === 0) return [];

  // Fetch restaurant details from the list view
  const restaurantIds = Array.from(byRestaurant.keys());
  const { data: venues } = await supabase
    .from("restaurant_list_view")
    .select("id, name, slug, location, image, rating, latitude, longitude")
    .in("id", restaurantIds);

  if (!venues || venues.length === 0) return [];

  const results: FoodCategoryResult[] = venues.map((v) => {
    const match = byRestaurant.get(v.id ?? "")!;
    const img =
      v.image && typeof v.image === "string" && v.image.trim() && v.image.trim() !== "null"
        ? v.image.trim()
        : "";
    return {
      restaurantId: v.id ?? "",
      restaurantName: v.name ?? "",
      slug: v.slug ?? "",
      location: v.location ?? DEFAULT_CITY_NAME,
      image: img,
      rating: v.rating ?? 4.0,
      cheapestMatch: match.cheapest,
      matchingItems: match.names,
      fitsBudget: match.cheapest <= budget,
    };
  });

  // Sort: budget-fit first (cheapest item ≤ budget), then by rating desc within each group
  results.sort((a, b) => {
    if (a.fitsBudget !== b.fitsBudget) return a.fitsBudget ? -1 : 1;
    return b.rating - a.rating;
  });

  return results.slice(0, 30);
}
