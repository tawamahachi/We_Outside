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

function placeholderImage(seed: string | number): string {
  return `https://picsum.photos/seed/${seed}/400/300`;
}

// ─── In-memory cache (avoids repeated network calls per render) ─────────────

let _listCache: RestaurantListItem[] | null = null;
let _listCacheTime = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const LIST_CACHE_KEY = "@restaurant_list_cache_v4";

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
export async function getAllRestaurants(
  options: { includeExcluded?: boolean } = {},
): Promise<RestaurantListItem[]> {
  const excludedSlugs = options.includeExcluded
    ? new Set<string>()
    : new Set(await getExcludedRestaurantSlugs());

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
    .map((r: RestaurantListViewRow) => {
      const about = asAboutArray(r.about);
      const vibes = deriveVibes(r.category, about, r.name);
      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        location: r.location ?? DEFAULT_CITY_NAME,
        description: r.category ?? "Restaurant",
        rating: r.rating ?? 4.0,
        priceLevel: r.price_level ?? "$$",
        image: (r.image && typeof r.image === 'string' && r.image.trim() && r.image.trim() !== 'null') ? r.image.trim() : placeholderImage(r.slug),
        trending: r.trending ?? false,
        estimatedTaxi: estimateTaxiUsd(r.latitude, r.longitude),
        costPerPerson: r.cost_per_person ?? 15,
        vibes,
      };
    });
  _listCacheTime = Date.now();
  await persistRestaurantList(_listCache ?? []).catch(() => {});
  return filterExcludedRestaurants(_listCache ?? [], excludedSlugs);
}

/** Get detailed data for a single restaurant by slug. Now async. */
export async function getRestaurantBySlug(
  slug: string,
): Promise<RestaurantDetail | null> {
  // 1. Fetch restaurant row
  const { data: rest, error: restErr } = await supabase
    .from("restaurants")
    .select("*")
    .eq("slug", slug)
    .single();

  if (restErr || !rest) return null;

  // 2. Fetch locations for this restaurant
  const { data: locs } = await supabase
    .from("locations")
    .select("*")
    .eq("restaurant_id", rest.id)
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
      image: `https://picsum.photos/seed/menu-${menuIdx++}/200/200`,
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
  if (images.length === 0) images.push(placeholderImage(slug));

  const aboutData = asAboutArray(primaryLoc?.about);
  const vibes = deriveVibes(primaryLoc?.category ?? null, aboutData, rest.name);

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
    image: (primaryLoc?.thumbnail && typeof primaryLoc.thumbnail === 'string' && primaryLoc.thumbnail.trim() && primaryLoc.thumbnail.trim() !== 'null') ? primaryLoc.thumbnail.trim() : placeholderImage(slug),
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
        !excludedSlugs.has(row.slug),
    )
    .map((row: MapLocationViewRow) => ({
      id: row.id,
      name: row.title ?? row.restaurant_name,
      lat: row.latitude,
      lng: row.longitude,
      type: row.category ?? "Restaurant",
      price: row.price_level ?? "$$",
      slug: row.slug,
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

/**
 * Build a single balanced meal combo.
 * 1 main + 1 starter/side + 1 drink, fitting within stopBudget.
 */
function buildMealCombo(
  allItems: PlanMenuItem[],
  stopBudget: number,
  exclude: Set<string>,
): PlanMenuItem[] | null {
  const mains = allItems.filter(
    (i) => i.type === "main" && !exclude.has(i.name),
  );
  const starters = allItems.filter(
    (i) => (i.type === "starter" || i.type === "side") && !exclude.has(i.name),
  );
  const drinks = allItems.filter(
    (i) => i.type === "drink" && !exclude.has(i.name),
  );
  const desserts = allItems.filter(
    (i) => i.type === "dessert" && !exclude.has(i.name),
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
    const usedMains = new Set<string>();

    for (let s = 0; s < 3; s++) {
      const combo = buildMealCombo(allItems, stopBudget, usedMains);
      if (!combo) break;
      if (combo[0]) usedMains.add(combo[0].name);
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
