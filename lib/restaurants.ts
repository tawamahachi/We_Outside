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
import { formatPromoLine, getLivePromos } from "./promos";
import {
  DEFAULT_CITY_NAME,
  DEFAULT_MAP_REGION,
  hasValidCoordinates,
} from "./location-config";
import { getExcludedRestaurantSlugs } from "./user-settings";
import { supabase } from "./supabase";
import {
  CUISINE_REGEXES,
  classifyActivities,
  classifyCuisines,
  classifyMealTypes,
  cuisineToCountry,
  groupVenues,
  servesFood,
  venueGroups,
} from "./venue-tags";
import type { MealItem, MealOption } from "./plan-types";
import { comboTotal, foldDuplicateItems, itemLineTotal } from "./plan-types";
import { matchVenueRows } from "./venue-search";
import { normalizeVibe } from "./vibes";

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

// ─── Metered feed RPCs ───────────────────────────────────────────────────────
// The pre-joined views are no longer readable by the `authenticated` role
// (20260720020000). All bulk reads go through get_venue_feed / get_map_feed —
// SECURITY DEFINER RPCs that rate-limit per user and keyset-paginate on `id`.
// These helpers loop the pages back into the full list so every caller can keep
// filtering/sorting client-side exactly as it did against the view. `.rpc` is
// untyped here (the RPCs post-date the generated types), hence the casts.

// ponytail: page size must be <= the PostgREST "Max rows" cap (1000). Stop-on-
// short-page assumes the server returns a full page until the end; a smaller Max
// rows would truncate every page and stop early. MAX_PAGES caps a runaway loop.
const FEED_PAGE_SIZE = 1000;
const FEED_MAX_PAGES = 50;

async function fetchFeedPages<T extends { id: string | null }>(
  fn: "get_venue_feed" | "get_map_feed",
  warnKey: string,
): Promise<T[]> {
  const rows: T[] = [];
  let after: string | null = null;
  for (let page = 0; page < FEED_MAX_PAGES; page++) {
    const { data, error } = await (supabase as any).rpc(fn, {
      p_after: after,
      p_limit: FEED_PAGE_SIZE,
    });
    if (error || !data) {
      warnRestaurantsOnce(warnKey, `[restaurants] ${fn} RPC failed`, error?.message);
      return []; // discard any partial pages so callers fall back to cache
    }
    const batch = data as T[];
    rows.push(...batch);
    if (batch.length < FEED_PAGE_SIZE) break; // short page → last page
    const last = batch[batch.length - 1];
    if (!last?.id) break; // no cursor to advance (shouldn't happen: id is PK)
    after = last.id;
  }
  return rows;
}

/** Full restaurant_list_view via the metered, paginated RPC; `[]` on error. */
export async function getVenueFeed(): Promise<RestaurantListViewRow[]> {
  const rows = await fetchFeedPages<RestaurantListViewRow>(
    "get_venue_feed",
    "venue-feed-rpc-failed",
  );
  // Reapply the old server order (trending DESC NULLS LAST, name) post-paging.
  return rows.sort((a, b) => {
    const ta = a.trending ? 1 : 0;
    const tb = b.trending ? 1 : 0;
    if (ta !== tb) return tb - ta;
    return (a.name ?? "").localeCompare(b.name ?? "");
  });
}

/** Full map_locations_view via the metered, paginated RPC; `[]` on error. */
export function getMapFeed(): Promise<MapLocationViewRow[]> {
  return fetchFeedPages<MapLocationViewRow>("get_map_feed", "map-feed-rpc-failed");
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
  /** Meals this venue plausibly serves (e.g. "breakfast", "dinner") — derived from name/category. */
  mealTypes: string[];
  /** Number of priced menu items — 0 for pure activity venues. */
  menuItemCount: number;
}

export interface MenuItem {
  name: string;
  price: number;
  description: string;
  type: string;
  image: string;
  /** Venue's own menu section ("Starters", "Cocktails"); "Other" when unfiled. */
  category: string;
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
  /** Flat, but ordered by menu section (`menu_categories.sort_order`) — group on `category`. */
  menu: MenuItem[];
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
// Menu-less pool (planner activity stops + concierge) — same feed, no menu filter.
let _menulessCache: RestaurantListItem[] | null = null;
let _menulessCacheTime = 0;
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
  _menulessCache = null;
  _menulessCacheTime = 0;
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
  const mealTypes = classifyMealTypes(r.name, r.category);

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
    mealTypes,
    menuItemCount: Number(r.menu_item_count || 0),
  };
}

/**
 * A list item in the shape the shared kind classifier reads. `description` is
 * the venue's Google category (see `mapListRow`) — the only food/activity signal
 * a list row carries.
 */
function venueKindOf(r: RestaurantListItem) {
  return {
    name: r.name,
    category: r.description,
    activities: r.activities,
    menuItemCount: r.menuItemCount,
  };
}

/** Can a person eat a meal here? The planner's food pool, the browse sections
 *  and the concierge snapshot all answer this the same way. */
export function isFoodVenue(r: RestaurantListItem): boolean {
  return servesFood(venueKindOf(r));
}

/** Which browse sections this venue belongs to ("food", "movies", …). Both, for
 *  a venue that feeds people and runs an activity. */
export function restaurantGroups(r: RestaurantListItem): string[] {
  return venueGroups(venueKindOf(r));
}

/** Ordered browse sections for a list of venues. Goes through `venueKindOf`
 *  rather than handing the items straight to `groupVenues` — a list item keeps
 *  its category in `description`, and the classifier would otherwise never see it. */
export function groupRestaurants(
  items: RestaurantListItem[],
): { key: string; label: string; venues: RestaurantListItem[] }[] {
  const tagged = items.map((item) => ({ ...venueKindOf(item), item }));
  return groupVenues(tagged).map((section) => ({
    ...section,
    venues: section.venues.map((v) => v.item),
  }));
}

export async function getAllRestaurants(
  options: { includeExcluded?: boolean; includeMenuless?: boolean } = {},
): Promise<RestaurantListItem[]> {
  const excludedSlugs = options.includeExcluded
    ? new Set<string>()
    : new Set(await getExcludedRestaurantSlugs());

  // The planner's activity stops need menu-less venues too. This pool skips the
  // menu_item_count > 0 filter, so it gets its own cache — every plan generation
  // hits it, and re-downloading the full feed each tap cost seconds.
  if (options.includeMenuless) {
    if (_menulessCache && Date.now() - _menulessCacheTime < CACHE_TTL) {
      return filterExcludedRestaurants(_menulessCache, excludedSlugs);
    }
    const data = await getVenueFeed();
    if (!data.length) {
      return filterExcludedRestaurants(_listCache ?? [], excludedSlugs);
    }
    const items = data.map(mapListRow);
    _menulessCache = items;
    _menulessCacheTime = Date.now();
    return filterExcludedRestaurants(items, excludedSlugs);
  }

  if (cacheValid()) {
    return filterExcludedRestaurants(_listCache!, excludedSlugs);
  }

  const persisted = await readPersistedRestaurantList();
  if (persisted) {
    return filterExcludedRestaurants(persisted, excludedSlugs);
  }

  const data = await getVenueFeed();

  if (!data.length) {
    warnRestaurantsOnce(
      "list-query-failed",
      "[restaurants] list query failed, returning cache or []",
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

/**
 * Flatten menu rows into section order: categories in the order given (the
 * query sorts by `sort_order`), items whose category is missing last, under
 * "Other". The venue page groups on `category` to rebuild the sections.
 */
export function groupMenuBySection(
  cats: { id: string; name: string }[],
  items: { name: string; price: number | null; description: string | null; item_type: string | null; category_id: string }[],
): MenuItem[] {
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const byCat = new Map<string, MenuItem[]>();
  for (const item of items) {
    const key = catName.has(item.category_id) ? item.category_id : "other";
    const bucket = byCat.get(key) ?? [];
    bucket.push({
      name: item.name,
      price: item.price ?? 0,
      description: item.description || "",
      type: item.item_type ?? "main",
      image: "",
      category: catName.get(key) ?? "Other",
    });
    byCat.set(key, bucket);
  }
  return [
    ...cats.flatMap((c) => byCat.get(c.id) ?? []),
    ...(byCat.get("other") ?? []),
  ];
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
    // Not `*`: menu_raw (verbatim dump) is REVOKE'd from authenticated
    // (20260720010000) so a bare `*` would 403. Keep in sync with the GRANT list.
    .select(
      "id, name, slug, description, price_range, created_at, updated_at, is_active, needs_reembed, cuisines, country, activities, vibes",
    )
    .eq("slug", slug)
    .eq("is_active" as any, true)
    .single();

  if (restErr || !rest) return null;

  // 2. Fetch locations for this restaurant (hidden branches are excluded).
  const { data: locs } = await supabase
    // Not `*`: sourcing columns (place_id, google_cid, emails, owner, …) are
    // REVOKE'd from authenticated (20260720010000). Keep in sync with the GRANT.
    .from("locations")
    .select(
      "id, restaurant_id, title, address, latitude, longitude, category, phone, website, status, google_maps_link, thumbnail, timezone, review_count, review_rating, images, about, created_at, updated_at, is_active",
    )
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

  // 5. Build the menu, grouped by section so the UI can render it like the
  //    printed menu.
  const menu = groupMenuBySection(cats ?? [], items ?? []);

  // 6. Build locations list
  const locations: LocationDetail[] = (locs ?? []).map((loc) => ({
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
    locations,
    about: aboutData,
  };
}

/** Get all locations with coordinates for the interactive map. Now async. */
export async function getMapLocations(): Promise<MapLocation[]> {
  const excludedSlugs = new Set(await getExcludedRestaurantSlugs());
  // menu_item_count lives on the list feed (the map feed lacks it); markers come
  // from the map feed. Both go through the metered RPCs.
  const [menuCounts, data] = await Promise.all([getVenueFeed(), getMapFeed()]);

  if (!data.length || !menuCounts.length) {
    warnRestaurantsOnce("map-query-failed", "[restaurants] map query failed");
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
  /** The venue's own menu section ("Beverages", "Cakes", "Starters") from
   *  `menu_categories`. The honest course signal: `item_type` defaults to
   *  "main" whenever the importer couldn't tell, which is how a $2 Babyccino
   *  ends up anchoring a "meal". Undefined for AI/concierge-built items. */
  category?: string;
}

export type PlanStopRole = "cafe" | "lunch" | "dinner" | "drinks" | "dessert";

const STOP_DEFS: Array<{
  role: PlanStopRole;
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
export function shuffled<T>(arr: T[], rng: () => number): T[] {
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

// ─── Dish-name classifiers ────────────────────────────────────────────────────
// `menu_items.item_type` defaults to "main" when the importer couldn't tell, so
// untyped drinks ("Teas", "Sparkling Water") masquerade as mains and used to
// anchor drink-only "meals". The NAME is the more honest signal: these
// classifiers guard every place an item is allowed to anchor a combo.

/** Names that clearly describe real food — overrides drink/side word hits
 *  ("Steak in red wine sauce", "Fish & Chips"). */
const FOOD_NAME_HINT_RE =
  /\b(steak|t-?bone|beef|chicken|pork|lamb|goat|oxtail|fish|bream|kapenta|prawns?|calamari|burgers?|pizzas?|pasta|spaghetti|linguine|penne|lasagn\w*|noodles?|wraps?|sandwich|toastie|panini|platter|ribs?|wings?|schnitzel|curry|stew|sadza|bowl|omelette|benedict|breakfast|salad|pie|quiche|halloumi|falafel|kebab|shawarma|espetada|gango|braai)\b/i;

const DRINK_NAME_RE =
  /\b(teas?|coffee|espresso|cappuccino|latte|americano|mocha|macchiato|juice|sodas?|soft drinks?|water|beers?|lager|cider|wines?|gin|vodka|whisk(e)?y|brandy|rum|cocktails?|mocktails?|milkshakes?|smoothies?|lemonade|coke|coca[- ]?cola|fanta|sprite|pepsi|cordial|hot chocolate|cocoa|frappe|cold brew|tonic|energy drink|red bull|drinks?)\b/i;

/** True when a dish NAME reads as a beverage (used for AI output too, where no
 *  item_type exists). Food-hinted names are never drinks. */
export function looksLikeDrinkName(name: string): boolean {
  const n = String(name ?? "");
  if (FOOD_NAME_HINT_RE.test(n)) return false;
  return DRINK_NAME_RE.test(n);
}

// ─── Venue-name matching ─────────────────────────────────────────────────────
// The concierge model copies venue names from its prompt, but small variants
// slip through ("Style Bar Borrowdale" for "Style Bar"). An exact-match pin
// lookup then silently fails and the drill-down plans a DIFFERENT venue than
// the one Tari committed to. Normalize + tolerate containment both ways.

function normalizeVenueKey(name: string): string {
  return String(name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** True when two venue names refer to the same venue (normalized equality, or
 *  one contains the other — shorter side must be substantial to avoid "Bar"
 *  matching everything). */
export function venueNamesMatch(a: string, b: string): boolean {
  const ka = normalizeVenueKey(a);
  const kb = normalizeVenueKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  const [short, long] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  return short.length >= 5 && long.includes(short);
}

const SIDE_NAME_RE =
  /\b(onion rings|coleslaw|slaw|garlic bread|bread rolls?|side salad|garden salad|extras?|add[- ]?ons?)\b|^\s*((hand[- ]cut\s+)?(chips|fries)|(mixed|steamed|seasonal|garden)?\s*veg(etables|gies)?)\s*$/i;

/** BARE staples ("Rice", "Sadza", "Pap") — never a meal on their own, so they
 *  can't anchor a combo. "Oxtail & Sadza" is not bare and anchors normally. */
const STAPLE_NAME_RE =
  /^\s*(plain\s+|steamed\s+|white\s+|brown\s+)?(rice|sadza|pap|ugali|mash(ed)?(\s+potatoes?)?|roti|naan|chapati|bread)\s*$/i;

/** Hot drinks — never part of an evening round (a dinner combo pairing beer
 *  with a coffee reads absurd; dessert/café stops still pour them). */
const HOT_DRINK_RE =
  /\b(coffee|espresso|cappuccino|latte|americano|mocha|macchiato|hot chocolate|cocoa|teas?|rooibos)\b/i;

// ─── Course roles ────────────────────────────────────────────────────────────
// The combos used to be assembled by price alone, which produced orders nobody
// would place: a beer + a babyccino as the "mains", a bare T-bone with no
// starch, sadza next to rice next to chips. Composing a real meal needs to know
// what each item IS, so every item gets one role and the builder follows the
// same pairing grammar the edge-function prompt already states.

export type ItemRole =
  /** Beverage. Required in a combo, never food. */
  | "drink"
  /** Finisher — only ever added on top of a complete meal. */
  | "dessert"
  /** Wings, samoosas: alongside a main, never the whole meal. */
  | "starter"
  /** Salad, slaw, veg: enhances a plate, never anchors one. */
  | "side"
  /** Plain starch (sadza, rice, chips) — never a meal on its own. */
  | "staple"
  /** Saucy partner that needs a staple under it: stews, curries, dovi. */
  | "relish"
  /** Dry protein that needs a starch under it: steak, braai, grilled chicken. */
  | "grill"
  /** Already a full meal in one item: burger, pizza, pasta, "served with …". */
  | "plate";

/** Menu SECTION names. Checked before `item_type` and before the dish name,
 *  because the venue's own section is the one signal the importer didn't guess. */
const CAT_DRINK_RE =
  /\b(drinks?|beverages?|bar|wines?|beers?|spirits?|cocktails?|mocktails?|smoothies?|juices?|shakes?|coffee|teas?|liquor|cellar|refreshments?)\b/i;
const CAT_DESSERT_RE =
  /\b(desserts?|cakes?|pastr(y|ies)|sweets?|ice ?cream|puddings?|bakery|bakes?|confection\w*)\b/i;
// "Light Meals" is deliberately NOT here — at a Harare café that section holds
// the toasties and wraps people actually order as lunch, not the nibbles.
const CAT_STARTER_RE =
  /\b(starters?|appeti[sz]ers?|snacks?|nibbles?|bites?|small plates?)\b/i;
const CAT_SIDE_RE = /\b(sides?|extras?|add[- ]?ons?|accompaniments?)\b/i;
/** A "Sadza" or "Starches" section — the thing that goes UNDER the relish. */
const CAT_STAPLE_RE = /\b(sadza|staples?|starches?)\b/i;
/** "Relish", "Stews", "Curries" — needs a staple beside it. */
const CAT_RELISH_RE = /\b(relish\w*|stews?|curr(y|ies)|casseroles?)\b/i;
/** "Grills", "Braai", "From the Grill" — needs a starch under it. */
const CAT_GRILL_RE = /\b(grills?|grilled|braai|barbecue|bbq|steaks?|roasts?)\b/i;
/** A salad is a side unless there's a protein in the name (Chicken Caesar). */
const CAT_SALAD_RE = /\bsalads?\b/i;

/** One item in a plate already — no second starch belongs beside it. */
const PLATE_NAME_RE =
  /\b(burgers?|pizzas?|calzone|wraps?|sandwich(es)?|toastie|panini|baguette|sub|pasta|spaghetti|linguine|penne|fettuccine|carbonara|bolognese|lasagn\w*|noodles?|ramen|pad thai|chow mein|stir[- ]?fry|fried rice|risotto|biryani|shawarma|kebabs?|burritos?|tacos?|quesadilla|platters?|breakfast|omelette|benedict|pies?|quiche|bowl)\b|&\s*chips\b|\bserved with\b/i;
/** Dry protein: needs a starch under it before it reads as a served meal. */
const GRILL_NAME_RE =
  /\b(steaks?|t-?bone|ribeye|sirloin|fillet|rump|braai|espetada|churrasco|gango|grilled|roast(ed)?|chops?|ribs?|thighs?|drumsticks?|wings?|(half|quarter|whole)\s+chicken|bream|schnitzel|espetada)\b/i;
/** The wet half of a staple+relish plate. */
const RELISH_NAME_RE =
  /\b(stew|curry|dovi|muriwo|covo|rape|greens|beans|mazondo|trotters|gravy|sauce|braise|potjie|goulash|chakalaka|matemba|kapenta|nyama)\b/i;
/** Sweet by name — the fallback when a venue has no "Desserts" section. */
const DESSERT_NAME_RE =
  /\b(cakes?|baklava|brownies?|cheesecake|puddings?|ice ?cream|gelato|sorbet|sundae|waffles?|crepes?|pancakes?|donuts?|doughnuts?|muffins?|scones?|croissants?|tarts?|tiramisu|halva|kunafa)\b/i;
/** Savoury proof — keeps "Steak Pie" and "Ham & Cheese" out of the dessert bucket. */
const MEAT_NAME_RE =
  /\b(beef|steak|chicken|pork|lamb|goat|mutton|fish|bream|prawns?|calamari|mince|bacon|ham|sausage|boerewors|kapenta|oxtail|tuna)\b/i;
/** Starches that can sit UNDER a grill or beside a relish. Wider than
 *  STAPLE_NAME_RE, which only guards the bare-name anchor case. */
const STARCH_NAME_RE =
  /\b(sadza|pap|ugali|mapfunde|bota|rice|chips|fries|mash(ed)?|potatoes?|roti|naan|chapati|couscous|polenta)\b/i;

/**
 * Give an item exactly ONE course role. Precedence: menu section → item_type →
 * dish name. Section first because it is the venue's own answer; the name
 * regexes only run when nothing better is available.
 */
export function classifyItem(it: PlanMenuItem): ItemRole {
  const cat = it.category ?? "";
  const name = it.name ?? "";
  const type = it.type;

  if (CAT_DRINK_RE.test(cat) || type === "drink" || looksLikeDrinkName(name)) return "drink";
  if (CAT_DESSERT_RE.test(cat) || type === "dessert") return "dessert";
  if (CAT_STARTER_RE.test(cat) || type === "starter") return "starter";
  if (CAT_SIDE_RE.test(cat) || type === "side") {
    return STAPLE_NAME_RE.test(name) ? "staple" : "side";
  }
  if (CAT_SALAD_RE.test(cat) && !MEAT_NAME_RE.test(name)) return "side";
  if (CAT_STAPLE_RE.test(cat)) return "staple";

  // Untyped/"main" rows — the default bucket the importer dumps everything into.
  if (DESSERT_NAME_RE.test(name) && !MEAT_NAME_RE.test(name)) return "dessert";
  if (STAPLE_NAME_RE.test(name)) return "staple";
  // A complete plate beats its section: "Fish & Chips" filed under Grills
  // already has its starch.
  if (PLATE_NAME_RE.test(name)) return "plate";
  if (CAT_GRILL_RE.test(cat)) return "grill";
  if (CAT_RELISH_RE.test(cat)) return "relish";
  if (GRILL_NAME_RE.test(name)) return "grill";
  if (RELISH_NAME_RE.test(name)) return "relish";
  if (SIDE_NAME_RE.test(name)) return "side";
  // ponytail: an unrecognised main is treated as a complete plate — the
  // permissive end, since demanding a starch for a dish we can't read would
  // drop real mains off small menus.
  return "plate";
}

/** Roles that can LEAD a combo. Also the cross-set reservation rule: two sets
 *  must not lead on the same dish, but they may share sadza, chips and a Coke. */
export function isAnchorRole(role: ItemRole): boolean {
  return role === "plate" || role === "grill" || role === "relish";
}

function isDrinkItem(it: PlanMenuItem): boolean {
  return classifyItem(it) === "drink";
}

/** Can this item anchor a meal? Not a drink, not a side/starter/dessert, and
 *  never a bare staple (rice/sadza alone is the "Sadza + Coke" bug). */
function isAnchorItem(it: PlanMenuItem): boolean {
  return isAnchorRole(classifyItem(it));
}

/** Name-only anchor test, for AI output where no type or section survives.
 *  Used to reserve dishes across a stop's sets — sides, staples and drinks are
 *  deliberately shareable, so only the leads count. */
export function isAnchorDish(name: string): boolean {
  return isAnchorRole(classifyItem({ name, price: 0, type: "main" }));
}

/** Broad protein families, walked across the three sets so each shows a
 *  different corner of the menu instead of a different price point.
 *  (FOOD_CATEGORY_KEYWORDS is browse-shaped — "burgers" spans beef and chicken —
 *  so it can't answer this.) */
const FAMILY_RE: Array<[string, RegExp]> = [
  ["red", /\b(beef|steak|t-?bone|ribeye|sirloin|rump|burgers?|oxtail|lamb|mutton|goat|pork|bacon|ham|ribs?|mince|boerewors|sausage|espetada|mazondo|trotters)\b/i],
  ["bird-sea", /\b(chicken|wings?|thighs?|drumsticks?|duck|turkey|fish|bream|hake|tuna|prawns?|calamari|seafood|kapenta|matemba|sushi|sashimi)\b/i],
  ["veg", /\b(veg\w*|vegetarian|halloumi|falafel|paneer|mushroom|beans|dovi|muriwo|covo|rape|greens|salads?|pasta|spaghetti|penne|linguine|lasagn\w*|margherita|cheese)\b/i],
];

function familyOf(name: string): string {
  for (const [key, re] of FAMILY_RE) if (re.test(name)) return key;
  return "other";
}

/**
 * True when a venue's menu can feed `people` a real meal near this stop budget:
 * at least 2 distinct anchor dishes priced within a person's share (so the 3
 * suggestion sets aren't forced onto one dish). Cafés that are all $2 teas plus
 * one $18 pasta fail this and get re-picked by selectItineraryVenues.
 */
export function canMenuFeedParty(
  items: PlanMenuItem[],
  stopBudget: number,
  people: number,
): boolean {
  const perHead = stopBudget / Math.max(1, people);
  // ponytail: 1.25 slack — a slightly-over anchor is fine, is_extra flags it
  const affordable = items.filter(
    (i) => isAnchorItem(i) && i.price <= perHead * 1.25,
  );
  return new Set(affordable.map((i) => i.name)).size >= 2;
}

type RoledItem = PlanMenuItem & { role: ItemRole };

/** How many candidate leads a tier evaluates. Every candidate gets a full
 *  build, so this caps the work on a 200-item menu; shuffled first, so which
 *  twelve you get still varies per re-roll. */
const LEAD_CANDIDATES = 12;

const sumPrice = (items: PlanMenuItem[]) => items.reduce((s, i) => s + i.price, 0);

/**
 * Build ONE complete party order the way a waiter would take it, not the way a
 * spreadsheet would sort it: a lead main, whatever that main NEEDS underneath
 * it (a relish gets its staple, a grill gets its starch), a drink per person,
 * then a side and — on the treat set — a dessert if the budget is still there.
 *
 * `tier` walks value → middle → treat, but only across builds that are already
 * complete meals: the cheap set is the cheapest REAL order, never the cheapest
 * lines on the menu. Returns null when this menu can't serve a proper meal at
 * all, so `buildStopCombos` shows two good sets instead of three bad ones.
 */
function buildPartyCombo(
  allItems: PlanMenuItem[],
  stopBudget: number,
  people: number,
  exclude: Set<string>,
  tier: number,
  rng: () => number = Math.random,
  excludeHotDrinks = false,
  prefer: Set<string> = new Set(),
): PlanMenuItem[] | null {
  const heads = Math.max(1, people);
  const roled: RoledItem[] = allItems.map((i) => ({ ...i, role: classifyItem(i) }));
  const byPrice = (a: PlanMenuItem, b: PlanMenuItem) => a.price - b.price;

  // Dishes the guest tapped on the menu (lowercased). A BIAS, not a constraint —
  // the AI prompt this replaces says "include these items if possible", and a
  // hard rule would let a preselected side alone pass as a meal. Every pairing
  // law below still applies; preferred items just win ties. Applied at each pick
  // site rather than by pre-sorting the pools, so the value→middle→treat tiering
  // and the price ordering it indexes into stay intact.
  const isPreferred = (i: PlanMenuItem) => prefer.has(i.name.trim().toLowerCase());
  // Stable sort: equal items keep the caller's shuffle order.
  const preferFirst = (a: PlanMenuItem, b: PlanMenuItem) =>
    Number(isPreferred(b)) - Number(isPreferred(a));

  // Anchors: fresh ones first, falling back to reuse on a small menu — a
  // second serving of the Beef Stew beats letting bare Rice anchor a "meal".
  const anchors = roled.filter((i) => isAnchorRole(i.role)).sort(byPrice);
  if (!anchors.length) return null; // drinks-and-cake menu — no meal here
  const leadPool = anchors.filter((i) => !exclude.has(i.name));

  const starches = roled
    .filter((i) => (i.role === "staple" || i.role === "side") && STARCH_NAME_RE.test(i.name))
    .sort(byPrice);
  const sides = roled
    .filter((i) => (i.role === "side" || i.role === "starter") && !STARCH_NAME_RE.test(i.name))
    .sort(byPrice);
  const desserts = roled.filter((i) => i.role === "dessert").sort(byPrice);

  let drinkPool = roled.filter((i) => i.role === "drink");
  if (excludeHotDrinks) {
    const cold = drinkPool.filter((d) => !HOT_DRINK_RE.test(d.name));
    if (cold.length) drinkPool = cold; // hot-only menu → keep what exists
  }
  const drinksFresh = drinkPool.filter((d) => !exclude.has(d.name));
  const drinks = (drinksFresh.length ? drinksFresh : drinkPool).slice().sort(byPrice);

  /** Tier index into a price-sorted pool: value → middle → treat. */
  const tierPick = <T,>(pool: T[]): T =>
    pool[tier <= 0 ? 0 : tier === 1 ? Math.floor((pool.length - 1) / 2) : pool.length - 1];

  const buildFrom = (lead: RoledItem): RoledItem[] | null => {
    const combo: RoledItem[] = [];

    // A table of 2+ never all orders the identical plate. The second main comes
    // from the same family at a near price, so the split reads as one table's
    // order rather than a steak beside a toasted sandwich.
    const mates = anchors
      .filter((a) => a.name !== lead.name)
      .sort((a, b) => {
        const stale = (x: RoledItem) => (exclude.has(x.name) ? 1 : 0);
        const fam = (x: RoledItem) => (familyOf(x.name) === familyOf(lead.name) ? 0 : 1);
        return (
          stale(a) - stale(b) ||
          fam(a) - fam(b) ||
          Math.abs(a.price - lead.price) - Math.abs(b.price - lead.price)
        );
      });
    // Offset the partner by the tier AND the lead, so a three-main menu yields
    // three different PAIRS. Keying on the tier alone still let two sets land on
    // the same two mains with only the drinks swapped.
    const partner = heads >= 2 && mates.length
      ? mates[(tier + anchors.indexOf(lead)) % mates.length]
      : undefined;
    const leadQty = partner ? Math.ceil(heads / 2) : heads;
    for (let i = 0; i < leadQty; i++) combo.push(lead);
    if (partner) for (let i = leadQty; i < heads; i++) combo.push(partner);

    // A bare T-bone is not a served meal and a lone stew is not a meal either:
    // every grill/relish portion gets a starch under it. A venue that lists no
    // starch at all can't be held to that — you can't order what isn't on the
    // menu — so the side step below rounds those plates out instead.
    const needy = combo.filter((i) => i.role === "grill" || i.role === "relish").length;
    if (needy && starches.length) {
      for (let i = 0; i < needy; i++) combo.push(starches[0]);
    }

    if (drinks.length) {
      const spent = sumPrice(combo);
      const fits = drinks.filter((d) => spent + d.price * heads <= stopBudget);
      // A preferred drink beats the tier pick — the guest asked for it by name.
      const drink = fits.find(isPreferred) ?? (fits.length ? tierPick(fits) : drinks[0]);
      const di = fits.indexOf(drink);
      const second = heads >= 2 && fits.length >= 2 ? (fits[di + 1] ?? fits[di - 1]) : undefined;
      const drinkQty = second ? Math.ceil(heads / 2) : heads;
      for (let i = 0; i < drinkQty; i++) combo.push(drink);
      if (second) for (let i = drinkQty; i < heads; i++) combo.push(second);
    }

    // Whatever's left goes on ONE shared side, then a dessert to close out the
    // treat set — never padding for its own sake, always after a complete meal.
    let spent = sumPrice(combo);
    const side = shuffled(sides.filter((s) => !combo.some((c) => c.name === s.name)), rng)
      .sort(preferFirst)
      .find((s) => spent + s.price <= stopBudget);
    if (side) {
      combo.push(side);
      spent += side.price;
    }
    if (tier >= 2) {
      const sweet = shuffled(desserts, rng)
        .sort(preferFirst)
        .find((d) => spent + d.price * heads <= stopBudget);
      if (sweet) for (let i = 0; i < heads; i++) combo.push(sweet);
    }

    return combo;
  };

  // Open each set on a different corner of the menu: rotate the LEAD's protein
  // family across the tiers, then fall back to the rest of the menu.
  const families = ["red", "bird-sea", "veg", "other"].filter((f) =>
    anchors.some((a) => familyOf(a.name) === f),
  );
  const wanted = families[tier % Math.max(1, families.length)];
  const buildsFrom = (pool: RoledItem[]) =>
    shuffled(pool, rng)
      .sort((a, b) =>
        preferFirst(a, b) ||
        Number(familyOf(b.name) === wanted) - Number(familyOf(a.name) === wanted))
      .slice(0, LEAD_CANDIDATES)
      .flatMap((lead) => {
        const combo = buildFrom(lead);
        return combo ? [{ lead, combo, total: sumPrice(combo) }] : [];
      })
      .sort((a, b) => a.total - b.total);

  // Unused leads first; a small menu where everything's been led already gets
  // served a second time rather than going without a set.
  let builds = buildsFrom(leadPool);
  if (!builds.length) builds = buildsFrom(anchors);
  if (!builds.length) return null;

  // A dish the guest tapped outranks the tier's family rotation — otherwise
  // this filter would discard the preferred lead whenever it sits outside the
  // family this tier happens to want, silently undoing the bias above.
  const preferredBuilds = builds.filter((b) => isPreferred(b.lead));
  const onFamily = builds.filter((b) => familyOf(b.lead.name) === wanted);
  const pool = preferredBuilds.length
    ? preferredBuilds
    : onFamily.length
      ? onFamily
      : builds;
  const fitting = pool.filter((b) => b.total <= stopBudget);
  // Nothing fits: serve the cheapest COMPLETE order and let the app flag the
  // overflow — an honest over-budget meal beats a cheap non-meal.
  return fitting.length ? tierPick(fitting).combo : pool[0].combo;
}

// ─── AI Itinerary Selection (deterministic venue picker) ─────────────────────
// Code picks the venues — matched by cuisine/country + vibe + activity + budget,
// de-duplicated across all 3 plan options, with over-budget flagged — then the
// AI only writes meal combos + copy (see lib/ai-planner.ts).

export type ItineraryVariant = "balanced" | "experience" | "budget";

export interface ItineraryStopPlan {
  role: PlanStopRole | "activity";
  roleLabel: string;
  /** TOTAL party budget allotted to this stop (not per person). */
  stopBudget: number;
  restaurant: RestaurantListItem;
  isActivity: boolean;
  /** Activity stops: the activity that matched (e.g. "roller skating"). */
  activityKeyword?: string;
  /** Activity stops with no usable ticket price ("Free with your visit" / "Price at door"). */
  costNote?: string;
  /** Live promo line for this venue, already sanitised (see lib/promos.ts).
   *  Undefined when the venue has nothing running right now. */
  promo?: string;
  /** Priced menu items (empty for a pure activity venue). */
  menuItems: PlanMenuItem[];
  /** Deterministic combos with is_extra already computed (AI-failure fallback). */
  fallbackMealOptions: MealOption[];
  /** Always false — food venues are never reused across plans. Kept for API
   *  stability. (An activity venue may repeat across the 3 variants when it's the
   *  only one that fits; that isn't flagged here.) */
  reused: boolean;
}

export interface ItineraryPlanSkeleton {
  variant: ItineraryVariant;
  title: string;
  tagline: string;
  stops: ItineraryStopPlan[];
  /** Constraints this generation could NOT honour (see `coverageNotes`). Same
   *  array on every variant — it describes the round, not the route. */
  notes?: PlanNote[];
}

export interface PlanNote {
  /** One user-facing sentence. */
  text: string;
  /** The only repair on offer: drop the map radius and search city-wide. */
  fix?: "widen";
}

export interface ItineraryCriteria {
  /** TOTAL party budget for the whole night (matches the UI slider). */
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
  /** Hard geographic bound from the map's radius control. When set, venues
   *  outside it are never picked — no city-wide fallback, and `location` is
   *  ignored (the drawn radius is the more precise statement of the same thing). */
  near?: { lat: number; lng: number; radiusKm: number };
  /** Exact venue names to use (bypasses normal selection — used by concierge drill-down). */
  pinnedVenueNames?: string[];
  /** Subset of pinnedVenueNames the concierge designated as activity stops.
   *  Harare activity venues all carry menus, so without this they'd be
   *  consumed as food stops and the activity would vanish from the plan. */
  pinnedActivityVenueNames?: string[];
  /** Meal being planned ("breakfast" | "brunch" | "lunch" | "dinner" | "supper" | ...).
   *  Venues that don't serve it are effectively never picked. */
  mealType?: string;
  /** Ids of venues running a live promo right now — a small ranking nudge in
   *  `rankFoodCandidates`. `selectItineraryVenues` fills this; callers don't. */
  livePromoIds?: Set<string>;
}

const ACTIVITY_EMOJI: Record<string, string> = {
  movies: "🎬",
  bowling: "🎳",
  park: "🌳",
  painting: "🎨",
  "roller skating": "⛸️",
  "live music": "🎵",
  games: "🎮",
  "outdoor adventure": "🏹",
};

const VARIANT_COPY: Record<ItineraryVariant, { title: string; tagline: string }> = {
  balanced: { title: "The Balanced Night", tagline: "A bit of everything, kept on budget." },
  experience: { title: "The Experience", tagline: "Lean into the standout spots." },
  budget: { title: "Budget-Smart", tagline: "Maximum vibes, minimum spend." },
};

/** Batch-fetch priced menu items for several restaurants at once. */
export async function getMenuItemsForRestaurants(
  ids: string[],
): Promise<Map<string, PlanMenuItem[]>> {
  const out = new Map<string, PlanMenuItem[]>();
  if (ids.length === 0) return out;
  // menu_categories(name) is the venue's own section ("Beverages", "Cakes") —
  // the one course signal item_type doesn't guess at. Same join the ticket
  // lookup below already does.
  const { data } = await supabase
    .from("menu_items")
    .select("restaurant_id, name, price, item_type, menu_categories(name)")
    .in("restaurant_id", ids)
    .gt("price", 0);
  for (const item of data ?? []) {
    const bucket = out.get(item.restaurant_id) ?? [];
    const cat = item.menu_categories as { name?: string | null } | null;
    bucket.push({
      name: item.name,
      price: item.price ?? 0,
      type: item.item_type ?? "main",
      category: cat?.name ?? undefined,
    });
    out.set(item.restaurant_id, bucket);
  }
  return out;
}

export interface ActivityTicketItem {
  name: string;
  price: number | null;
  category: string | null;
}

/** Every activity venue in Harare also sells food, so the ticket line has to be
 *  found by category, not by "has a menu". Unlike the food fetch this keeps
 *  null-priced rows — a cinema whose ticket prices we don't have is a different
 *  answer from a bar where the live music is free. */
async function getActivityTicketItems(
  ids: string[],
): Promise<Map<string, ActivityTicketItem[]>> {
  const out = new Map<string, ActivityTicketItem[]>();
  if (ids.length === 0) return out;
  const { data } = await supabase
    .from("menu_items")
    .select("restaurant_id, name, price, menu_categories(name)")
    .in("restaurant_id", ids);
  for (const item of data ?? []) {
    const bucket = out.get(item.restaurant_id) ?? [];
    const cat = item.menu_categories as { name?: string | null } | null;
    bucket.push({ name: item.name, price: item.price, category: cat?.name ?? null });
    out.set(item.restaurant_id, bucket);
  }
  return out;
}

/** Categories/items that price the activity itself rather than the food.
 *  Word-bounded on purpose: bare /fee/ matches "Coffee" and bare /pass/ matches
 *  "Passion Fruit", which is how a $2 espresso becomes a cinema ticket. */
const TICKET_TEXT =
  /\b(tickets?|admissions?|entrance|entry|fees?|price list|sessions?|hire|rentals?|passe?s?)\b|\bactivit/i;
/** Rows inside a ticket category that aren't standard adult admission: concession
 *  tiers, and add-ons that undercut the real ticket (Road House files $1 "3D
 *  Glasses" under MOVIE TICKETS, which would otherwise win on price). */
const NOT_ADMISSION_TEXT =
  /kid|child|under|senior|toddler|glasses|combo|popcorn|refill|\b\d+\s*(?:-|to)\s*\d+\s*(?:yr|year)/i;
/** Category names that ARE the door charge, as opposed to à-la-carte extras
 *  billed on top of it. Narrower than TICKET_TEXT: "hire", "sessions" and
 *  "price list" price a single activity, not entry to the venue. */
const ADMISSION_TEXT = /\b(entrance|admissions?|entry|tickets?)\b/i;

/**
 * Resolve what an activity stop actually costs from the venue's own ticket
 * rows. Returns a one-line "Tickets" option priced for the whole party, or a
 * note when the venue has no usable price.
 *
 * ponytail: keyword matching is literal — CycleHub's "cycling" doesn't match its
 * "Bicycle Hire" category, so it falls through to the cheapest ticket. Add a
 * keyword→synonym map only if the activity vocabulary grows.
 */
export function pickActivityTicket(
  items: ActivityTicketItem[],
  activityKeyword: string | undefined,
  people: number,
): { option: MealOption } | { note: string } {
  // Activity chips are plural ("movies"), venue categories singular
  // ("MOVIE TICKETS") — strip the trailing s so the two meet.
  const kw = (activityKeyword?.trim().toLowerCase() ?? "").replace(/s$/, "");
  const text = (it: ActivityTicketItem) => `${it.category ?? ""} ${it.name}`.toLowerCase();
  const matchesKeyword = (it: ActivityTicketItem) => !!kw && text(it).includes(kw);

  const tickets = items.filter(
    (it) => TICKET_TEXT.test(it.category ?? "") || TICKET_TEXT.test(it.name) || matchesKeyword(it),
  );
  // No ticket category at all — a restaurant whose "activity" is live music or a
  // playground you don't pay for.
  if (!tickets.length) return { note: "Free with your visit" };

  // "PRICE LIST" at Roller's holds skating, bowling, VR and PS gaming — the
  // keyword is what picks the one the plan actually booked.
  const onKeyword = tickets.filter(matchesKeyword);
  let scoped = onKeyword.length ? onKeyword : tickets;

  // A venue with a real door charge prices the STOP by that, not by its cheapest
  // à-la-carte line. Eden Place lists a $5 Entrance beside 15 individual
  // activities, the cheapest of which is a $1 pool table — quoting $1 for a night
  // out there is worse than quoting nothing. Applied after the keyword scope so
  // Roller's "PRICE LIST" (skating vs bowling vs VR) still resolves by keyword.
  const admission = scoped.filter((it) => ADMISSION_TEXT.test(it.category ?? ""));
  if (admission.length) scoped = admission;

  const adult = scoped.filter((it) => !NOT_ADMISSION_TEXT.test(it.name));
  const priced = (adult.length ? adult : scoped).filter((it) => (it.price ?? 0) > 0);
  // Ticket rows exist but carry no prices (Road House Cinema).
  if (!priced.length) return { note: "Price at door" };

  const cheapest = priced.reduce((a, b) => ((b.price ?? 0) < (a.price ?? 0) ? b : a));
  const party = Array.from({ length: Math.max(1, people) }, () => ({
    name: cheapest.name,
    price: cheapest.price ?? 0,
    type: "ticket",
  }));
  // Infinity: a ticket price is what it is — nothing to flag as over-budget.
  return { option: toMealOption(party, Infinity, "Tickets") };
}

/** Convert a priced combo into a MealOption: duplicate portions collapse into
 *  one qty line ("2× Burger"), and lines that spill past the budget get is_extra. */
export function toMealOption(
  combo: PlanMenuItem[],
  stopBudget: number,
  label: string,
): MealOption {
  const folded = foldDuplicateItems(
    combo.map((it) => ({ dish: it.name, price: it.price })),
  );
  let cumulative = 0;
  const items: MealItem[] = folded.map((it) => {
    cumulative += itemLineTotal(it);
    return { ...it, is_extra: cumulative > stopBudget };
  });
  return {
    combo_name: label,
    items,
    combo_total: comboTotal(items),
  };
}

/**
 * Build up to 3 complete party combos for a stop (value → middle → treat).
 * Each set anchors on a different dish when the menu allows, feeds the whole
 * party (portion per person + drink per person), and spends toward the stop's
 * total budget instead of minimising it. Never emits a drink-only set.
 *
 * `preferNames` (lowercased dish names) biases the picks toward dishes the guest
 * chose off the menu — the venue page's preselection. Only the first set that
 * can use a preferred anchor gets it: anchors are reserved into `usedItems`
 * between sets, which is what keeps the three sets meaningfully different.
 */
export function buildStopCombos(
  items: PlanMenuItem[],
  stopBudget: number,
  usedItems: Set<string>,
  rng: () => number = Math.random,
  people: number = 1,
  excludeHotDrinks = false,
  preferNames: Set<string> = new Set(),
): MealOption[] {
  const out: MealOption[] = [];
  const seenSets = new Set<string>(); // guard against identical small-menu repeats
  for (let s = 0; s < 3; s++) {
    const combo = buildPartyCombo(items, stopBudget, people, usedItems, s, rng, excludeHotDrinks, preferNames);
    if (!combo) break;
    const key = combo.map((i) => i.name).sort().join("|");
    if (seenSets.has(key)) break; // menu exhausted — identical set adds nothing
    seenSets.add(key);
    // Reserve only the ANCHORS. Staples, sides and drinks are shared kitchen
    // infrastructure — banning Set A's chips from Sets B and C is what left the
    // last set as a bare T-bone with nothing under it and nothing to drink.
    for (const it of combo) {
      if (isAnchorItem(it)) usedItems.add(it.name);
    }
    out.push(toMealOption(combo, stopBudget, SET_LABELS[s]));
  }
  return out;
}

/**
 * Dish names on this menu that read as one of the tags the guest tapped
 * (cuisine chips, and the craving keys the browse rail uses) — fed to
 * `buildStopCombos` as `preferNames`, so picking "Italian" biases the sets
 * toward the pasta rather than the T-bone. A bias, not a filter: the venue was
 * already chosen for those tags (`rankFoodCandidates` +100), and a menu with no
 * matching line still gets a proper meal.
 *
 * Both taxonomies, because the chips straddle them: CUISINE_REGEXES knows
 * "tikka" is Indian, FOOD_CATEGORY_KEYWORDS knows a brownie is a dessert (the
 * cuisine regex only matches the literal word "dessert").
 */
export function dishesMatchingTags(
  items: PlanMenuItem[],
  tags: string[],
): Set<string> {
  const tests: Array<(name: string) => boolean> = [];
  for (const raw of tags) {
    const key = raw.trim().toLowerCase();
    const re = CUISINE_REGEXES[key];
    if (re) tests.push((n) => re.test(n));
    const words = FOOD_CATEGORY_KEYWORDS[key];
    if (words) tests.push((n) => words.some((w) => n.includes(w)));
  }
  const out = new Set<string>();
  if (!tests.length) return out;
  for (const item of items) {
    const name = item.name.trim().toLowerCase();
    if (tests.some((t) => t(name))) out.add(name);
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

/**
 * Nudge for a venue running a live promo tonight. Deliberately small: below the
 * vibe match (+40) and far below cuisine (+100), so it separates venues that
 * were already comparable and can never pull an off-cuisine or wrong-meal venue
 * into the plan. A promo is a tiebreaker, not a bid.
 */
const PROMO_BOOST = 25;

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
    mealType?: string;
    livePromoIds?: Set<string>;
  },
): ScoredVenue[] {
  const { vibe, cuisines, stopBudget, variant, chosen, mealType, livePromoIds } = opts;
  // vibe may arrive as "COZY", "cozy,quick grab", or "cozy | free text" — fold to
  // canonical lowercase keys once so the +40 boost survives casing + multi-select.
  const wantVibes = vibe
    ? vibe.split(/[,|]/).map(normalizeVibe).filter((v): v is string => v !== null)
    : [];
  const score = (r: RestaurantListItem): number => {
    let s = 0;
    // Wrong meal time (e.g. a coffee shop for dinner) — a penalty far outside
    // RELEVANCE_BAND, so such venues are only ever picked when NOTHING that
    // serves this meal exists in the pool.
    if (mealType && r.mealTypes.length && !r.mealTypes.includes(mealType)) s -= 500;
    if (cuisines.length && r.cuisines.some((c) => cuisines.includes(c))) s += 100;
    if (wantVibes.length && r.vibes.some((rv) => wantVibes.includes(rv))) s += 40;
    if (livePromoIds?.has(r.id)) s += PROMO_BOOST;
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
  role: PlanStopRole | "activity";
  roleLabel: string;
  stopBudget: number;
  restaurant: RestaurantListItem;
  isActivity: boolean;
  /** Activity stops: the activity that matched (e.g. "roller skating"). */
  activityKeyword?: string;
  reused: boolean;
}

export interface RawItineraryPlan {
  variant: ItineraryVariant;
  stops: RawItineraryStop[];
}

/**
 * Slugs whose venue sits within `radiusKm` of the given point. Rows are map
 * feed rows — one per BRANCH — so a chain is in range when its NEAREST branch
 * is, matching what the map markers imply ("any pin inside the circle").
 * Exported for unit testing; `selectItineraryVenues` wraps it with DB I/O.
 */
export function slugsWithinRadius(
  rows: Array<{
    slug: string | null;
    latitude: number | null;
    longitude: number | null;
  }>,
  near: { lat: number; lng: number; radiusKm: number },
): Set<string> {
  const inRange = new Set<string>();
  for (const row of rows) {
    if (!row.slug || row.latitude == null || row.longitude == null) continue;
    if (inRange.has(row.slug)) continue;
    if (
      getDistanceKm(near.lat, near.lng, row.latitude, row.longitude) <=
      near.radiusKm
    ) {
      inRange.add(row.slug);
    }
  }
  return inRange;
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
  const { budget, vibe = "", cuisines = [], stops = 3, excludedVenueNames = [] } = criteria;
  const mealType = criteria.mealType?.trim().toLowerCase() || undefined;

  // Venues the concierge designated as activity stops. Every Harare activity
  // venue carries a menu, so without the designation the food loop (which runs
  // first) would consume e.g. Roller's as a dinner stop and the skating would
  // vanish. Requiring real activity tags is the deepest mislabel guard — a
  // plain restaurant the model tagged "activity" stays food. Fuzzy name match,
  // same as the pin filter in selectItineraryVenues.
  let activities = criteria.activities ?? [];
  const designatedIds = new Set<string>();
  if (criteria.pinnedActivityVenueNames?.length) {
    const designated = pool.filter(
      (r) =>
        r.activities.length > 0 &&
        criteria.pinnedActivityVenueNames!.some((p) => venueNamesMatch(p, r.name)),
    );
    for (const r of designated) designatedIds.add(r.id);
    if (designated.length && !activities.length) {
      activities = designated.flatMap((r) => r.activities);
    }
  } else if (!activities.length && criteria.pinnedVenueNames?.length) {
    // No explicit designation (e.g. model returned venues[] without a
    // stop_breakdown) — fall back to menuless pinned venues, which can only
    // appear in the plan as activity stops.
    const pins = criteria.pinnedVenueNames;
    activities = pool
      .filter((r) => !isFoodVenue(r) && r.activities.length > 0 && pins.some((p) => venueNamesMatch(p, r.name)))
      .flatMap((r) => r.activities);
  }

  // A restaurant-first activity spot: Puttery Barn sells dinner AND $10 putt-putt,
  // Eden Place burgers AND quad bikes. Rather than forcing a choice, it holds the
  // last food role and the activity stop in the same route, so the timeline reads
  // "eat here, then play here". Code decides this, not the model — a plan that
  // depends on the LLM repeating a venue name verbatim across two arrays is a plan
  // that silently loses the activity whenever it doesn't.
  const dualVenue = designatedIds.size
    ? pool.find((r) => designatedIds.has(r.id) && isFoodVenue(r))
    : undefined;

  // `isFoodVenue`, not `menuItemCount > 0`: a cinema sells popcorn and an arcade
  // sells snacks, and counting either as a restaurant is how "just dinner"
  // requests ended up at an activity venue.
  const allFoodVenues = pool.filter((r) => isFoodVenue(r) && !designatedIds.has(r.id));
  // A pinned drill-down can legitimately hold nothing BUT the dual venue.
  if (allFoodVenues.length === 0 && !dualVenue) return [];

  // Exclude venues seen in prior generations; fall back to the full pool if
  // too few fresh venues remain to fill all 3 variant route slots.
  const excluded = new Set(excludedVenueNames.map((n) => n.trim().toLowerCase()));
  const minNeeded = Math.max(1, Math.min(stops, STOP_DEFS.length)) * 3;
  const freshVenues = excluded.size > 0
    ? allFoodVenues.filter((r) => !excluded.has(r.name.trim().toLowerCase()))
    : allFoodVenues;
  const foodPool = freshVenues.length >= minNeeded ? freshVenues : allFoodVenues;

  const wantActivity = activities.length > 0 || designatedIds.size > 0;
  const activityPool = designatedIds.size
    ? pool.filter((r) => designatedIds.has(r.id))
    : wantActivity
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

    let dualUsedForFood = false;

    for (const def of roles) {
      const ranked = rankFoodCandidates(foodPool, {
        vibe,
        cuisines,
        stopBudget: perFoodBudget,
        variant,
        chosen,
        mealType,
        livePromoIds: criteria.livePromoIds,
      });
      // Sample from the top of the ranked list instead of always taking #1, so
      // repeat prompts surface different (still on-cuisine, on-budget) venues.
      const pick = sampleRankedVenue(ranked, rng);
      if (!pick) {
        // Food pool exhausted for this role. The dual venue fills it rather than
        // the route losing a meal — and only here, as a filler: pre-assigning it a
        // role would evict a venue the concierge actually promised for dinner.
        // Roles run in order, so it lands late, next to its own activity stop.
        if (dualVenue && !dualUsedForFood && !chosen.has(dualVenue.id)) {
          dualUsedForFood = true;
          chosen.add(dualVenue.id); // one variant only, same as any other food venue
          stopsForVariant.push({
            role: def.role,
            roleLabel: def.label,
            stopBudget: perFoodBudget,
            restaurant: dualVenue,
            isActivity: false,
            reused: false,
          });
        }
        continue; // pool exhausted for this variant — skip, never reuse
      }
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
      // ponytail: one activity stop max per route; multi-activity nights would
      // need per-stop role wiring here.
      // Prefer a venue no other variant took; when nothing fresh is left (one
      // designated venue, or a thin pool) reuse it rather than silently dropping
      // the stop — the 3 variants are alternative plans for the same night, and
      // the user asked for an activity in all of them. Reuse only when this
      // variant found food of its own, though: a variant holding nothing but a
      // repeat of another plan's activity is noise, not a third option.
      const fresh = activityPool.filter((r) => !chosen.has(r.id));
      const eligible = fresh.length ? fresh : stopsForVariant.length ? activityPool : [];
      const ranked = [...eligible].sort((a, b) => b.rating - a.rating);
      // When the dual venue already took a food role, the activity MUST be that
      // same venue — that adjacency is the whole point of the dual stop.
      const pick = dualUsedForFood
        ? dualVenue
        : ranked.length
          ? ranked[weightedTopIndex(ranked.length, rng)]
          : undefined;
      if (pick) {
        chosen.add(pick.id);
        const matched = pick.activities.find((a) => activities.includes(a));
        stopsForVariant.push({
          role: "activity",
          roleLabel: `${ACTIVITY_EMOJI[matched ?? ""] ?? "🎟️"} ${(matched ?? "Activity").toUpperCase()}`,
          // Resolved from the venue's own ticket rows in selectItineraryVenues —
          // an activity costs what it costs, not a slice of the slider.
          stopBudget: 0,
          restaurant: pick,
          isActivity: true,
          activityKeyword: matched,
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

export interface PlanTagCounts {
  /** Food venues per cuisine key — a cuisine on a menuless venue can't feed a stop. */
  cuisines: Record<string, number>;
  /** Venues per activity key, menuless included (a cinema is the normal case). */
  activities: Record<string, number>;
  vibes: Record<string, number>;
}

/**
 * How many venues actually sit behind each chip, in the pool the planner would
 * draw from — so the setup screen can grey out what it cannot deliver rather
 * than accepting the tap and quietly ignoring it.
 *
 * `near` matters: the same "Movies" chip is real city-wide (2 cinemas) and empty
 * inside a 3 km circle, which is exactly the mismatch that made the picks read
 * as random. Counted the same way `assignItineraryVenues` pools venues.
 */
export async function getPlanTagCounts(
  near?: { lat: number; lng: number; radiusKm: number },
): Promise<PlanTagCounts> {
  const [pool0, mapRows] = await Promise.all([
    getAllRestaurants({ includeMenuless: true }),
    near ? getMapFeed() : Promise.resolve([] as MapLocationViewRow[]),
  ]);
  let pool = pool0;
  if (near) {
    const inRange = slugsWithinRadius(mapRows, near);
    pool = pool.filter((r) => inRange.has(r.slug));
  }

  const counts: PlanTagCounts = { cuisines: {}, activities: {}, vibes: {} };
  const bump = (bucket: Record<string, number>, keys: string[]) => {
    for (const key of keys) bucket[key] = (bucket[key] ?? 0) + 1;
  };
  for (const r of pool) {
    bump(counts.activities, r.activities);
    if (!isFoodVenue(r)) continue;
    bump(counts.cuisines, r.cuisines);
    bump(counts.vibes, r.vibes);
  }
  return counts;
}

/** "chinese", "roller skating" → "Chinese", "Roller skating". */
function tagLabel(tag: string): string {
  return tag.charAt(0).toUpperCase() + tag.slice(1);
}

/** ["chinese","thai"] → "Chinese or Thai". */
function tagPhrase(tags: string[]): string {
  const labels = tags.map(tagLabel);
  return labels.length <= 1
    ? (labels[0] ?? "")
    : `${labels.slice(0, -1).join(", ")} or ${labels[labels.length - 1]}`;
}

/**
 * What the guest asked for that this pool could not deliver.
 *
 * Selection is best-effort by design — an off-cuisine venue beats no plan at all
 * — but silently answering "Chinese + a cinema" with pizza and fried chicken is
 * exactly what makes the results read as random. The scoring is fine; the
 * *silence* is the bug. Say what got dropped, and (inside a drawn radius, the
 * usual culprit) offer the one repair that helps.
 *
 * Pure — takes the pool the selector actually drew from, so "in range" means the
 * same thing here as it did there.
 */
export function coverageNotes(
  pool: RestaurantListItem[],
  criteria: ItineraryCriteria,
  plans: RawItineraryPlan[],
): PlanNote[] {
  const notes: PlanNote[] = [];
  if (!plans.length) return notes;
  const fix = criteria.near ? ("widen" as const) : undefined;
  const where = criteria.near ? `within ${criteria.near.radiusKm} km` : "in the pool";

  // Activities: one stop max per route by design, so the only honest complaint
  // is "not a single route got one".
  const activities = criteria.activities ?? [];
  if (activities.length && !plans.some((p) => p.stops.some((s) => s.isActivity))) {
    notes.push({
      text: `No ${tagPhrase(activities)} venue ${where} — these routes are food only.`,
      fix,
    });
  }

  const cuisines = criteria.cuisines ?? [];
  if (cuisines.length) {
    const foodStops = plans.flatMap((p) => p.stops.filter((s) => !s.isActivity));
    const missed = foodStops.filter(
      (s) => !s.restaurant.cuisines.some((c) => cuisines.includes(c)),
    ).length;
    if (foodStops.length && missed) {
      const available = pool.filter(
        (r) => isFoodVenue(r) && r.cuisines.some((c) => cuisines.includes(c)),
      ).length;
      notes.push({
        text: available
          ? `Only ${available} ${tagPhrase(cuisines)} ${available === 1 ? "kitchen" : "kitchens"} ${where}, so ${missed} of ${foodStops.length} stops are the nearest thing.`
          : `No ${tagPhrase(cuisines)} kitchen ${where} — showing the closest matches instead.`,
        fix,
      });
    }
  }

  // Budget realism: the slider is a PARTY total split across stops, so $15 over
  // two stops is $8 a stop — worth saying before the combos disappoint.
  const foodStopCount = Math.max(
    ...plans.map((p) => p.stops.filter((s) => !s.isActivity).length),
  );
  const perStop = Math.round(criteria.budget / Math.max(foodStopCount, 1));
  if (foodStopCount > 0 && perStop < 12) {
    const party = Math.max(1, criteria.people ?? 2);
    notes.push({
      text: `$${criteria.budget} across ${foodStopCount} ${foodStopCount === 1 ? "stop" : "stops"} is about $${perStop} a stop for ${party === 1 ? "1 person" : `${party} people`} — expect quick bites, not sit-down mains.`,
    });
  }

  return notes;
}

/**
 * Select venues for 3 distinct plan options, then fetch menus and build combos.
 * Wraps the pure `assignItineraryVenues` with DB I/O.
 *
 * ponytail: no semantic pre-filter here — every input to this path (vibe,
 * cuisine, activity, mealType) is a closed-vocabulary chip, so `rankFoodCandidates`
 * matches those tags exactly and with the weights we actually tuned (+100 cuisine
 * vs +40 vibe). Embedding them into a sentence only blurred that, and cost an
 * `embed-query` round trip inside the 12s selection race in ai-planner. RAG still
 * runs on the free-text surfaces (concierge, home feed, meal-finder) where it earns
 * its keep. Revisit if this path ever takes free text.
 */
export async function selectItineraryVenues(
  criteria: ItineraryCriteria,
): Promise<ItineraryPlanSkeleton[]> {
  // Promos ride along with the pool fetch: they nudge ranking (PROMO_BOOST) AND
  // get carried onto the chosen stops, so both the prompt and the UI describe
  // the same offer the selector scored on. getLivePromos never throws.
  // Coordinates only when a radius was drawn. getMapFeed (not getMapLocations)
  // — the latter drops menu_item_count === 0, which would strip every pure
  // activity venue out of the radius pool.
  const [pool0, livePromos, mapRows] = await Promise.all([
    getAllRestaurants({ includeMenuless: true }),
    getLivePromos(),
    criteria.near ? getMapFeed() : Promise.resolve([] as MapLocationViewRow[]),
  ]);
  const promoCriteria: ItineraryCriteria = {
    ...criteria,
    livePromoIds: new Set(livePromos.keys()),
  };
  let pool = pool0;

  // When the concierge has already committed to specific venues, pin them.
  // Fuzzy match — an exact compare silently dropped model name variants and
  // the drill-down then planned a completely different venue than promised.
  if (criteria.pinnedVenueNames?.length) {
    const pins = criteria.pinnedVenueNames;
    const pinned = pool.filter((r) => pins.some((p) => venueNamesMatch(p, r.name)));
    // Fall through to normal selection if none of the pins matched the DB.
    if (pinned.length >= 1) pool = pinned;
  }

  // The map's radius is a HARD bound — unlike the suburb hint below there is no
  // widening pass. An empty pool here returns no plans on purpose; the caller
  // tells the user to widen the radius rather than quietly planning city-wide.
  if (criteria.near) {
    const inRange = slugsWithinRadius(mapRows, criteria.near);
    pool = pool.filter((r) => inRange.has(r.slug));
    if (pool.length === 0) return [];
  }

  // Suburb is a PREFERENCE, not a hard filter: narrow to it only when it holds
  // enough venues to fill all 3 variants, otherwise plan city-wide. At >= 2 a
  // thin suburb (2 venues in Avondale) starved the third variant entirely and
  // the user saw 2 plans instead of 3 — venues never repeat across variants, so
  // the pool must cover every slot. Same arithmetic as assignItineraryVenues's
  // exclusion fallback, for the same reason.
  //
  // Everything else the user picked (vibe/cuisine/activity/mealType) is scored
  // in rankFoodCandidates, which sees the whole pool — ~160 rows sorted in
  // memory is not a bottleneck worth pre-filtering over the network.
  //
  // Skipped entirely when `near` is set: the drawn radius already says where,
  // more precisely, and this block's widening rule is exactly the city-wide
  // fallback a hard radius forbids.
  if (
    !criteria.pinnedVenueNames?.length &&
    !criteria.near &&
    criteria.location?.trim() &&
    criteria.location.toLowerCase() !== "anywhere"
  ) {
    const loc = criteria.location.trim().toLowerCase();
    const localPool = pool.filter((r) => r.location.toLowerCase().includes(loc));
    const minLocal = Math.max(1, Math.min(criteria.stops ?? 3, STOP_DEFS.length)) * 3;
    if (localPool.length >= minLocal) pool = localPool;
  }

  let rawByVariant = assignItineraryVenues(pool, promoCriteria);
  if (rawByVariant.length === 0) return [];

  // ── Batch-fetch menus, then build combos with cross-variant different-dish tracking ──
  const collectFoodIds = (plans: RawItineraryPlan[]) =>
    Array.from(
      new Set(plans.flatMap((v) => v.stops.filter((s) => !s.isActivity).map((s) => s.restaurant.id))),
    );
  const collectActivityIds = (plans: RawItineraryPlan[]) =>
    Array.from(
      new Set(plans.flatMap((v) => v.stops.filter((s) => s.isActivity).map((s) => s.restaurant.id))),
    );
  const people = Math.max(1, criteria.people ?? 2);
  // Tickets don't depend on the feedability gate below (it never trims activity
  // venues), so fetch them concurrently with the menus instead of after.
  const initialActivityIds = collectActivityIds(rawByVariant);
  const [menus, tickets] = await Promise.all([
    getMenuItemsForRestaurants(collectFoodIds(rawByVariant)),
    getActivityTicketItems(initialActivityIds),
  ]);

  // ── Feedability gate: re-pick venues whose menus can't feed the party ────────
  // A café of $2 teas with one $18 pasta ranks well on cost but can't serve a
  // real meal for this budget — swap those venues out and assign again.
  // ponytail: one retry pass; replacement venues aren't re-checked.
  if (!criteria.pinnedVenueNames?.length) {
    // Never trim a venue that's also carrying an activity stop: dropping it from
    // the pool un-designates it on the retry pass, and the activity disappears
    // from the plan entirely.
    const activityIds = new Set(initialActivityIds);
    const unfeedable = new Set<string>();
    for (const v of rawByVariant) {
      for (const s of v.stops) {
        if (s.isActivity || activityIds.has(s.restaurant.id)) continue;
        if (!canMenuFeedParty(menus.get(s.restaurant.id) ?? [], s.stopBudget, people)) {
          unfeedable.add(s.restaurant.id);
        }
      }
    }
    if (unfeedable.size) {
      const trimmed = pool.filter((r) => !unfeedable.has(r.id));
      const retry = assignItineraryVenues(trimmed, promoCriteria);
      if (retry.length) {
        const missing = collectFoodIds(retry).filter((id) => !menus.has(id));
        if (missing.length) {
          for (const [id, items] of await getMenuItemsForRestaurants(missing)) {
            menus.set(id, items);
          }
        }
        rawByVariant = retry;
      }
    }
  }

  // The retry pass can hand an activity stop to a different venue — top up
  // tickets for any newcomer ids (usually a no-op).
  const newActivityIds = collectActivityIds(rawByVariant).filter(
    (id) => !initialActivityIds.includes(id),
  );
  if (newActivityIds.length) {
    for (const [id, items] of await getActivityTicketItems(newActivityIds)) {
      tickets.set(id, items);
    }
  }

  const usedItemsByVenue = new Map<string, Set<string>>();
  const eveningMeal = /^(dinner|supper)$/.test(criteria.mealType?.trim().toLowerCase() ?? "");
  const tags = criteria.cuisines ?? [];
  // Computed against the same `pool` the picks came from, after the feedability
  // retry — so it describes the venues the user is actually being shown.
  const notes = coverageNotes(pool, criteria, rawByVariant);

  return rawByVariant.map(({ variant, stops: rawStops }) => ({
    variant,
    title: VARIANT_COPY[variant].title,
    tagline: VARIANT_COPY[variant].tagline,
    notes,
    stops: rawStops.map((s): ItineraryStopPlan => {
      // Sanitised here, once, so no downstream consumer (prompt, timeline chip)
      // has to remember that this string was written by venue staff.
      const promo = formatPromoLine(livePromos.get(s.restaurant.id)) || undefined;
      if (s.isActivity) {
        // menuItems stays empty — the AI must never see the venue's 130 burgers.
        const ticket = pickActivityTicket(tickets.get(s.restaurant.id) ?? [], s.activityKeyword, people);
        return "option" in ticket
          ? { ...s, promo, stopBudget: ticket.option.combo_total, menuItems: [], fallbackMealOptions: [ticket.option] }
          : { ...s, promo, costNote: ticket.note, menuItems: [], fallbackMealOptions: [] };
      }
      // Shuffle the menu so the AI payload (and the deterministic fallback) see a
      // varied item order — a recurring venue then yields different combos too.
      const items = shuffled(menus.get(s.restaurant.id) ?? [], Math.random);
      const usedItems = usedItemsByVenue.get(s.restaurant.id) ?? new Set<string>();
      usedItemsByVenue.set(s.restaurant.id, usedItems);
      // Evening plans never pour coffee/tea in the round — except at a
      // dessert/café wind-down stop, where it's the point.
      const excludeHot = eveningMeal && s.role !== "dessert" && s.role !== "cafe";
      return {
        ...s,
        promo,
        menuItems: items,
        fallbackMealOptions: buildStopCombos(
          items, s.stopBudget, usedItems, Math.random, people, excludeHot,
          dishesMatchingTags(items, tags),
        ),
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
  const restaurantIds = new Set(byRestaurant.keys());
  const venues = (await getVenueFeed()).filter(
    (v) => v.id && restaurantIds.has(v.id),
  );

  if (venues.length === 0) return [];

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
