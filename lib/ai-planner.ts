/**
 * AI-powered date planner using Deepseek via Supabase Edge Functions.
 * Uses the recommended Harare lifestyle expert prompt with
 * financial accuracy, geographical logic, and local context.
 */

import { supabase } from "./supabase";
import type { Database } from "./database.types";

type RestaurantRow = Database["public"]["Tables"]["restaurants"]["Row"];
type VenueLocationRow = Pick<
  Database["public"]["Tables"]["locations"]["Row"],
  "address" | "category" | "review_rating" | "review_count"
>;
type VenueCategoryRow = Pick<
  Database["public"]["Tables"]["menu_categories"]["Row"],
  "restaurant_id" | "id" | "name" | "sort_order"
>;
type VenueItemRow = Pick<
  Database["public"]["Tables"]["menu_items"]["Row"],
  "restaurant_id" | "category_id" | "name" | "price"
>;
type VenueSummaryRow = Pick<
  Database["public"]["Views"]["restaurant_list_view"]["Row"],
  "id" | "name" | "location" | "category" | "rating" | "review_count"
>;

const _warnedPlannerPaths = new Set<string>();

function warnPlannerOnce(key: string, message: string, detail?: unknown): void {
  if (_warnedPlannerPaths.has(key)) return;
  _warnedPlannerPaths.add(key);
  console.warn(message, detail);
}

function isLikelyNetworkError(err: unknown): boolean {
  const msg = String(
    (err as { message?: string })?.message ?? err ?? "",
  ).toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("failed to send a request") ||
    msg.includes("err_name_not_resolved") ||
    msg.includes("network") ||
    msg.includes("timeout")
  );
}

function buildOfflinePlans(
  budget: number,
  people: number,
  stops: number,
  vibe: string,
  location: string,
): AIPlan[] {
  const stopCount = Math.max(1, Math.min(5, stops || 2));
  const perStopBase = Math.max(6, Math.floor(budget / stopCount));
  const place = location || "Harare";
  const vibeLabel = vibe || "mixed vibe";

  const buildItinerary = (offset: number): ItineraryItem[] => {
    const timeline = ["12:00", "14:30", "17:00", "19:30", "21:00"];
    const labels = [
      "Starter Spot",
      "Main Meal",
      "Coffee Break",
      "Drinks Stop",
      "Nightcap",
    ];
    return Array.from({ length: stopCount }).map((_, idx) => {
      const perStop = Math.max(
        5,
        perStopBase + offset + (idx % 2 === 0 ? 1 : -1),
      );
      const comboA = Math.max(4, Math.round(perStop * 0.8));
      const comboB = Math.max(5, Math.round(perStop * 0.95));
      return {
        time: timeline[idx] ?? `${12 + idx * 2}:00`,
        activity: `Curated ${vibeLabel} stop with options sized for ${people} ${people === 1 ? "person" : "people"}.`,
        location: `${labels[idx] ?? `Stop ${idx + 1}`} · ${place}`,
        estimated_cost_usd: perStop,
        meal_options: [
          {
            combo_name: "Combo A",
            combo_total: comboA,
            items: [
              {
                dish: "Chef pick",
                price: Math.max(3, Math.round(comboA * 0.6)),
              },
              {
                dish: "Drink",
                price: Math.max(
                  1,
                  comboA - Math.max(3, Math.round(comboA * 0.6)),
                ),
              },
            ],
          },
          {
            combo_name: "Combo B",
            combo_total: comboB,
            items: [
              {
                dish: "Main + side",
                price: Math.max(4, Math.round(comboB * 0.7)),
              },
              {
                dish: "Extra",
                price: Math.max(
                  1,
                  comboB - Math.max(4, Math.round(comboB * 0.7)),
                ),
                is_extra: true,
              },
            ],
          },
        ],
      };
    });
  };

  const optionA = buildItinerary(0);
  const optionB = buildItinerary(2);
  const optionC = buildItinerary(-1);

  return [optionA, optionB, optionC].map((itinerary, idx) => ({
    mode: "offline" as const,
    plan_title: ["Balanced Route", "Experience Route", "Budget-Smart Route"][
      idx
    ],
    tagline: `Offline fallback plan for ${vibeLabel} in ${place}.`,
    itinerary,
    total_estimated_spend: itinerary.reduce(
      (sum, i) => sum + i.estimated_cost_usd,
      0,
    ),
    pro_tip:
      "Live pricing is temporarily unavailable. Totals are estimates until network connectivity is restored.",
  }));
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface MealItem {
  dish: string;
  price: number;
  is_extra?: boolean;
}

export interface MealOption {
  combo_name: string;
  items: MealItem[];
  combo_total: number;
}

export interface ItineraryItem {
  time: string;
  activity: string;
  location: string;
  meal_options: MealOption[];
  estimated_cost_usd: number;
}

export interface AIPlan {
  plan_title: string;
  tagline: string;
  itinerary: ItineraryItem[];
  total_estimated_spend: number;
  pro_tip: string;
  mode?: "live" | "offline";
}

export interface AIPlansResponse {
  options: AIPlan[];
}

// ─── Supabase-based menu & venue context ─────────────────────────────────────

/** Fetch full menu text for a restaurant by name (for AI prompt context) */
async function getMenuContextForRestaurant(restaurantName: string): Promise<{
  name: string;
  menu: string;
  address: string;
  category: string;
  rating: number | null;
  reviewCount: number;
}> {
  const { data: rest } = await supabase
    .from("restaurants")
    .select("id, name, slug")
    .ilike("name", restaurantName)
    .maybeSingle();

  if (!rest)
    return {
      name: restaurantName,
      menu: "",
      address: "Harare",
      category: "Restaurant",
      rating: null,
      reviewCount: 0,
    };

  const [{ data: locData }, { data: catsData }, { data: itemsData }] =
    await Promise.all([
      supabase
        .from("locations")
        .select("address, category, review_rating, review_count")
        .eq("restaurant_id", rest.id)
        .order("review_count", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("menu_categories")
        .select("id, name, sort_order")
        .eq("restaurant_id", rest.id)
        .order("sort_order"),
      supabase
        .from("menu_items")
        .select("name, price, category_id")
        .eq("restaurant_id", rest.id),
    ]);

  const loc = locData as VenueLocationRow | null;
  const cats = (catsData ?? []) as VenueCategoryRow[];
  const items = (itemsData ?? []) as VenueItemRow[];

  // Build human-readable menu text
  const catMap = new Map<string, string[]>();
  for (const c of cats ?? []) catMap.set(c.id, []);
  for (const item of items ?? []) {
    const bucket = catMap.get(item.category_id);
    if (bucket) {
      bucket.push(item.price ? `${item.name} $${item.price}` : item.name);
    }
  }

  const menuText = (cats ?? [])
    .map((c) => {
      const entries = catMap.get(c.id) ?? [];
      return `  [${c.name}]\n    ${entries.slice(0, 10).join("\n    ")}`;
    })
    .join("\n");

  return {
    name: rest.name,
    menu: menuText,
    address: loc?.address ?? "Harare",
    category: loc?.category ?? "Restaurant",
    rating: loc?.review_rating ?? null,
    reviewCount: loc?.review_count ?? 0,
  };
}

async function buildVenueContext(): Promise<string> {
  const { data: restaurantsData } = await supabase
    .from("restaurant_list_view")
    .select("id, name, location, category, rating, review_count")
    .order("review_count", { ascending: false })
    .limit(20);

  const restaurants = (restaurantsData ?? []) as VenueSummaryRow[];

  if (!restaurants?.length) return "No venue data available.";

  const restaurantIds = restaurants.map((restaurant) => restaurant.id);
  const [{ data: categoriesData }, { data: itemsData }] = await Promise.all([
    supabase
      .from("menu_categories")
      .select("restaurant_id, id, name, sort_order")
      .in("restaurant_id", restaurantIds)
      .order("sort_order"),
    supabase
      .from("menu_items")
      .select("restaurant_id, category_id, name, price")
      .in("restaurant_id", restaurantIds),
  ]);

  const categoriesByRestaurant = new Map<string, VenueCategoryRow[]>();
  for (const category of categoriesData ?? []) {
    const bucket = categoriesByRestaurant.get(category.restaurant_id) ?? [];
    bucket.push(category);
    categoriesByRestaurant.set(category.restaurant_id, bucket);
  }

  const itemsByRestaurant = new Map<string, VenueItemRow[]>();
  for (const item of itemsData ?? []) {
    const bucket = itemsByRestaurant.get(item.restaurant_id) ?? [];
    bucket.push(item);
    itemsByRestaurant.set(item.restaurant_id, bucket);
  }

  const buildMenuText = (restaurantId: string) => {
    const categories = categoriesByRestaurant.get(restaurantId) ?? [];
    const items = itemsByRestaurant.get(restaurantId) ?? [];
    const itemsByCategory = new Map<string, string[]>();

    for (const item of items) {
      const bucket = itemsByCategory.get(item.category_id) ?? [];
      bucket.push(item.price ? `${item.name} $${item.price}` : item.name);
      itemsByCategory.set(item.category_id, bucket);
    }

    return categories
      .map((category) => {
        const entries = itemsByCategory.get(category.id) ?? [];
        return `  [${category.name}]\n    ${entries.slice(0, 10).join("\n    ")}`;
      })
      .join("\n");
  };

  return restaurants
    .map(
      (restaurant: VenueSummaryRow) => `--- ${restaurant.name} ---
Address: ${restaurant.location ?? "Harare"}
Category: ${restaurant.category ?? "Restaurant"}
Rating: ${restaurant.rating ?? "N/A"}/5 (${restaurant.review_count ?? 0} reviews)
Menu:
${buildMenuText(restaurant.id) || "  No menu data"}`,
    )
    .join("\n\n");
}

// ─── AI Planner ──────────────────────────────────────────────────────────────

export async function generateAIPlans(
  budget: number,
  vibe: string,
  location: string,
  transport: string,
  people: number = 2,
  stops: number = 2,
  cuisine?: string,
): Promise<AIPlan[]> {
  // ── Quota check ──────────────────────────────────────────────────────────
  let quotaSource = "free_quota";
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: quota } = await supabase.rpc("check_ai_plan_quota", {
        p_user_id: user.id,
      });

      const q = quota as Record<string, unknown> | null;
      if (q && !q.allowed) {
        throw new Error(
          "You've used all your AI plans this month. Upgrade to Vibe Pass for unlimited planning, or grab a credit pack.",
        );
      }
      if (q?.source) quotaSource = String(q.source);
    }
  } catch (err) {
    // Re-throw quota errors, but swallow network issues (let the edge function handle it)
    if (
      String((err as { message?: string })?.message ?? "").includes(
        "AI plans this month",
      )
    ) {
      throw err;
    }
    warnPlannerOnce(
      "quota-check-failed",
      "[ai-planner] quota check unavailable, proceeding",
      err,
    );
  }

  let venueContext = "";
  try {
    const contextTimeout = new Promise<string>((_, reject) =>
      setTimeout(() => reject(new Error("Timeout generating venue context")), 5000)
    );
    venueContext = await Promise.race([buildVenueContext(), contextTimeout]);
  } catch (err) {
    warnPlannerOnce(
      "venue-context-failed",
      "[ai-planner] venue context unavailable, continuing with fallback context",
      err,
    );
  }

  const { data, error } = await supabase.functions.invoke("curate-vibe", {
    body: {
      action: "generateAIPlans",
      budget,
      vibe,
      location,
      transport,
      people,
      stops,
      cuisine,
      venueContext,
    },
  });

  if (error) {
    if (isLikelyNetworkError(error)) {
      warnPlannerOnce(
        "generate-plans-network-failed",
        "[ai-planner] network issue, using offline plans",
        error,
      );
      return buildOfflinePlans(budget, people, stops, vibe, location);
    }
    warnPlannerOnce(
      "generate-plans-edge-failed",
      "[ai-planner] edge function failed",
      error,
    );
    throw new Error("AI service error. Please try again in a moment.");
  }

  const parsed = data?.data as AIPlansResponse;

  if (
    !parsed ||
    !parsed.options ||
    !Array.isArray(parsed.options) ||
    parsed.options.length === 0
  ) {
    warnPlannerOnce(
      "generate-plans-empty",
      "[ai-planner] empty options from edge function, using offline plans",
    );
    return buildOfflinePlans(budget, people, stops, vibe, location);
  }

  // Validate each plan
  for (const plan of parsed.options) {
    if (
      !plan.itinerary ||
      !Array.isArray(plan.itinerary) ||
      plan.itinerary.length === 0
    ) {
      warnPlannerOnce(
        "generate-plans-incomplete",
        "[ai-planner] incomplete plan from edge function, using offline plans",
      );
      return buildOfflinePlans(budget, people, stops, vibe, location);
    }
  }

  // ── Increment usage after successful generation ────────────────────────
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      await supabase.rpc("increment_ai_plan_usage", {
        p_user_id: user.id,
        p_source: quotaSource === "subscription" ? "subscription" : quotaSource,
      });
    }
  } catch {
    // Non-critical — don't fail the plan generation
  }

  return parsed.options.map((plan) => ({ ...plan, mode: plan.mode ?? "live" }));
}

// ─── Retry helper ──────────────────────────────────────────────────────────────

async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 1000,
): Promise<T> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === maxAttempts) throw err;
      await new Promise((res) =>
        setTimeout(res, baseDelayMs * 2 ** (attempt - 1)),
      );
    }
  }
  // unreachable but satisfies TS
  throw new Error("withRetry exhausted");
}

// ─── Per-Restaurant Meal Combos ──────────────────────────────────────────────

const COMBO_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 h

export async function generateRestaurantCombos(
  restaurantName: string,
  budget: number,
  people: number = 2,
  preselectedItems: string[] = [],
  previousCombos: MealOption[] = [],
): Promise<MealOption[]> {
  // Try to load a cached result as fallback
  let cachedCombos: MealOption[] | null = null;
  try {
    const { default: AsyncStorage } =
      await import("@react-native-async-storage/async-storage");
    const cacheKey = `@combos_v1_${restaurantName}_${budget}_${people}`;
    const raw = await AsyncStorage.getItem(cacheKey);
    if (raw) {
      const { ts, data } = JSON.parse(raw);
      if (Date.now() - ts < COMBO_CACHE_TTL_MS) cachedCombos = data;
    }
  } catch {
    /* cache miss — ok */
  }

  try {
    const result = await withRetry(async () => {
      const ctx = await getMenuContextForRestaurant(restaurantName);
      if (!ctx.menu.trim())
        throw new Error("No menu data available for this restaurant.");

      const { data, error } = await supabase.functions.invoke("curate-vibe", {
        body: {
          action: "generateRestaurantCombos",
          budget,
          people,
          resolvedName: ctx.name,
          menuContext: ctx.menu,
          preselectedItems,
          previousCombos,
        },
      });

      if (error) throw new Error(error.message ?? "Edge function error");

      const parsed = data?.data as { combos: MealOption[] };
      if (!parsed?.combos?.length)
        throw new Error("No combos generated. Try a higher budget.");
      return parsed.combos;
    });

    // Persist to cache
    try {
      const { default: AsyncStorage } =
        await import("@react-native-async-storage/async-storage");
      const cacheKey = `@combos_v1_${restaurantName}_${budget}_${people}`;
      await AsyncStorage.setItem(
        cacheKey,
        JSON.stringify({ ts: Date.now(), data: result }),
      );
    } catch {
      /* cache write failure — ok */
    }

    return result;
  } catch (err) {
    if (cachedCombos) {
      warnPlannerOnce(
        "restaurant-combos-using-cache",
        "[ai-planner] using stale cached combos",
        err,
      );
      return cachedCombos;
    }
    throw err;
  }
}

// ─── Date Ideas from Nearby Venues ───────────────────────────────────────────

export interface DateStop {
  venue: string;
  activity: string;
  meal_options: MealOption[];
  estimated_cost_usd: number;
}

export interface DateIdea {
  idea_title: string;
  tagline: string;
  vibe: string;
  stops: DateStop[];
  total_estimated_spend: number;
  pro_tip: string;
}

/**
 * Generate date ideas using ONLY the provided nearby venues.
 * @param nearbyVenues – list of { name, type, price } objects within the user's radius
 * @param budget – hard budget cap in USD
 * @param people – number of people (default 2)
 */
export async function generateDateIdeas(
  nearbyVenues: { name: string; type: string; price: string }[],
  budget: number,
  people: number = 2,
  stops: number = 2,
): Promise<DateIdea[]> {
  if (nearbyVenues.length === 0)
    throw new Error("No restaurants found in your radius. Try expanding it.");

  // Build venue + menu context by fetching from Supabase in parallel
  const venueContexts = await Promise.all(
    nearbyVenues.map((v) => getMenuContextForRestaurant(v.name)),
  );

  const venueBlocks = nearbyVenues
    .map((v, i) => {
      const ctx = venueContexts[i];
      return `--- ${v.name} ---
Type: ${v.type}
Price: ${v.price}
Address: ${ctx.address}
Rating: ${ctx.rating ?? "N/A"}/5
Menu:
${ctx.menu || "  No menu data"}`;
    })
    .join("\n\n");

  const { data, error } = await supabase.functions.invoke("curate-vibe", {
    body: {
      action: "generateDateIdeas",
      budget,
      people,
      stops,
      venueBlocks,
    },
  });

  if (error) {
    warnPlannerOnce(
      "date-ideas-edge-failed",
      "[ai-planner] date ideas edge function failed",
      error,
    );
    throw new Error("AI service error. Try again.");
  }

  const parsed = data?.data as { ideas: DateIdea[] };

  if (
    !parsed ||
    !parsed.ideas ||
    !Array.isArray(parsed.ideas) ||
    parsed.ideas.length === 0
  ) {
    throw new Error(
      "No date ideas generated. Try a higher budget or wider radius.",
    );
  }

  return parsed.ideas;
}
