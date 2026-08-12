/**
 * AI-powered date planner using Deepseek via Supabase Edge Functions.
 * Uses the recommended Harare lifestyle expert prompt with
 * financial accuracy, geographical logic, and local context.
 */

import { supabase } from "./supabase";
import type { Database } from "./database.types";
import type {
  MealItem,
  MealOption,
  ItineraryItem,
  AIPlan,
  AIPlansResponse,
} from "./plan-types";
import { comboTotal, foldDuplicateItems, itemLineTotal, itemQty, portionCount } from "./plan-types";
import {
  selectItineraryVenues,
  buildStopCombos,
  dishesMatchingTags,
  shuffled,
  looksLikeDrinkName,
  isAnchorDish,
  classifyItem,
  getVenueFeed,
  getMenuItemsForRestaurants,
  type ItemRole,
  type ItineraryPlanSkeleton,
  type PlanMenuItem,
} from "./restaurants";

/**
 * Kill switch for every LLM pass that builds MEALS OR PLANS — the plan tab
 * (generate + reshuffle) and the venue combos on the home tab, map and venue
 * page. With it off both run on the same pure code: `selectItineraryVenues`
 * picks the venues and `buildStopCombos` builds the meals, which is already the
 * deterministic draft the plan tab shows first. Meals land immediately, cost no
 * AI credits and survive a provider outage. What's lost is the model-written
 * copy — plan titles fall back to the fixed `VARIANT_COPY` and combo names to
 * the fixed `SET_LABELS` ("Set A") instead of "The Braai Board".
 *
 * Deterministic is the DEFAULT: the AI passes only run when
 * `EXPO_PUBLIC_AI_PLANNER=1` is explicitly set. An unset var (an EAS cloud build
 * with no environment entry) therefore ships the code planner rather than
 * silently re-enabling the model. Expo inlines public env vars at build time, so
 * flipping it needs a rebuild.
 *
 * The CONCIERGE is deliberately not gated: free-text chat is the one surface
 * with no algorithmic equivalent. It meters its own credits in
 * app/(tabs)/concierge.tsx, and its plan drill-down comes back through this
 * module, so with the flag off the concierge talks and the code plans.
 *
 * ponytail: env flag, no settings screen — this is a deployment choice, not a
 * per-user one. Swap in a remote-config read if it ever has to flip per install.
 */
export const AI_PLANNER_ENABLED = process.env.EXPO_PUBLIC_AI_PLANNER === "1";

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

// ─── Food-only venue allowlist ────────────────────────────────────────────────
// Only venues whose category matches one of these strings are included in the
// AI context. All other venue types (pottery, art, gym, etc.) are excluded.
const FOOD_CATEGORIES = new Set([
  "restaurant",
  "café",
  "cafe",
  "bar",
  "grill",
  "bakery",
  "bistro",
  "brasserie",
  "food court",
  "pizzeria",
  "pizza",
  "sushi",
  "steakhouse",
  "fast food",
  "street food",
  "buffet",
  "fine dining",
  "pub",
  "lounge",
  "diner",
  "eatery",
  "takeaway",
  "takeout",
  "food",
  "brunch",
  "breakfast",
  "lunch",
  "dinner",
  "chophouse",
  "smokehouse",
  "tuckshop",
  "kitchen",
  "shisa nyama",
  "braai",
  "coffee shop",
  "tea room",
  "juice bar",
  "cocktail bar",
  "wine bar",
  "sports bar",
  "rooftop bar",
  "nightclub",  // included because they serve food & drinks
  "club",
]);

/** Returns true if a venue's category string indicates it serves food/drinks. */
function isFoodVenue(category: string | null | undefined): boolean {
  if (!category) return false;
  const lc = category.toLowerCase().trim();
  // Direct match
  if (FOOD_CATEGORIES.has(lc)) return true;
  // Partial match — e.g. "Contemporary Restaurant", "Bar & Grill"
  for (const token of FOOD_CATEGORIES) {
    if (lc.includes(token)) return true;
  }
  return false;
}

// ─── Non-food menu category denylist ─────────────────────────────────────────
// Menu categories whose names match these keywords are skipped when building
// the AI context. This prevents pottery/craft/merchandise lines appearing as
// food items in the prompt.
const NON_FOOD_CATEGORY_KEYWORDS = [
  "pottery",
  "ceramic",
  "craft",
  "art",
  "workshop",
  "class",
  "session",
  "activity",
  "merchandise",
  "retail",
  "gift",
  "souvenir",
  "clothing",
  "apparel",
  "equipment",
  "supply",
  "supplies",
  "tool",
  "booking",
  "admission",
  "ticket",
  "entry",
  "service charge",
];

/** Returns true if a menu category name looks like a non-food category. */
function isNonFoodCategory(categoryName: string): boolean {
  const lc = categoryName.toLowerCase();
  return NON_FOOD_CATEGORY_KEYWORDS.some((kw) => lc.includes(kw));
}

// ─── Non-food dish name denylist (for post-processing) ────────────────────────
const NON_FOOD_DISH_KEYWORDS = [
  "pottery",
  "ceramic",
  "craft",
  "workshop",
  "class",
  "session",
  "activity",
  "merchandise",
  "ticket",
  "admission",
  "booking fee",
  "entry fee",
  "art supply",
  "paint",
  "brush",
  "canvas",
];

/** Returns true if a dish name looks like a non-food item. */
function isNonFoodDish(dishName: string): boolean {
  const lc = dishName.toLowerCase();
  return NON_FOOD_DISH_KEYWORDS.some((kw) => lc.includes(kw));
}

const _warnedPlannerPaths = new Set<string>();

function warnPlannerOnce(key: string, message: string, detail?: unknown): void {
  if (_warnedPlannerPaths.has(key)) return;
  _warnedPlannerPaths.add(key);
  console.warn(message, detail);
}

// ─── AI combo survival counters ──────────────────────────────────────────────
// Answers one question: how often does a DeepSeek combo actually reach the user
// instead of being thrown out and replaced by the deterministic builder? The AI
// combo path costs three parallel edge calls, the blank-response retries and the
// whole repair layer below — if survival is low it isn't paying for itself and
// the model should write copy only.
//
// Read `survivalPct` off the `[ai-planner][combo-stats]` log line, or call
// `getComboStats()` after a generation.
//
// ponytail: module-level counters, not a telemetry pipeline — a client never
// generates two plans at once. Wire to a table only if this has to answer the
// question across all users rather than one session.
export interface ComboStats {
  /** AI combos that reached de-duplication (the ones with a shot at surviving). */
  seen: number;
  /** Rejected in dedupe: no food anchor, under-portioned, or gutted by de-duping. */
  replaced: number;
  /** Rejected in sanitisation: all-non-food, or drink-only. */
  discarded: number;
  /** Stops where the AI returned no usable combo at all (never reach `seen`). */
  stopsEmpty: number;
  /** Compose calls that failed outright — that plan stayed fully deterministic. */
  callsFailed: number;
}

const _comboStats: ComboStats = {
  seen: 0,
  replaced: 0,
  discarded: 0,
  stopsEmpty: 0,
  callsFailed: 0,
};

function resetComboStats(): void {
  _comboStats.seen = 0;
  _comboStats.replaced = 0;
  _comboStats.discarded = 0;
  _comboStats.stopsEmpty = 0;
  _comboStats.callsFailed = 0;
}

/** Snapshot of the last generation's AI-combo survival counters. */
export function getComboStats(): ComboStats {
  return { ..._comboStats };
}

function reportComboStats(label: string): void {
  const { seen, replaced, discarded } = _comboStats;
  // `seen === 0` with `callsFailed > 0` means the AI never produced anything to
  // measure — a survival rate would be a divide-by-zero dressed up as a number.
  const survivalPct = seen > 0
    ? Math.round(((seen - replaced - discarded) / seen) * 100)
    : null;
  console.log(
    `[ai-planner][combo-stats] ${label}`,
    JSON.stringify({ ..._comboStats, survivalPct }),
  );
}


function buildOfflinePlans(
  budget: number,
  people: number,
  stops: number,
  vibe: string,
  location: string,
  restaurantNames?: string[],
): AIPlan[] {
  const stopCount = Math.max(1, Math.min(5, stops || 2));
  const perStopBase = Math.max(6, Math.floor(budget / stopCount));
  const place = location || "Harare";
  const vibeLabel = vibe || "mixed vibe";

  // Use real venue names when available, otherwise fall back to generic labels
  const genericLabels = [
    "Starter Spot",
    "Main Meal",
    "Coffee Break",
    "Drinks Stop",
    "Nightcap",
  ];
  const venueNames = restaurantNames && restaurantNames.length > 0
    ? restaurantNames
    : genericLabels;

  const buildItinerary = (offset: number, nameOffset: number): ItineraryItem[] => {
    const timeline = ["12:00", "14:30", "17:00", "19:30", "21:00"];
    return Array.from({ length: stopCount }).map((_, idx) => {
      const perStop = Math.max(
        5,
        perStopBase + offset + (idx % 2 === 0 ? 1 : -1),
      );
      const comboA = Math.max(4, Math.round(perStop * 0.8));
      const comboB = Math.max(5, Math.round(perStop * 0.95));
      // Pick a venue name cycling through the available names
      const venueName = venueNames[(idx + nameOffset) % venueNames.length];
      return {
        time: timeline[idx] ?? `${12 + idx * 2}:00`,
        activity: `Curated ${vibeLabel} stop with options sized for ${people} ${people === 1 ? "person" : "people"}.`,
        location: venueName,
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
          {
            combo_name: "Combo C",
            combo_total: comboB + 2,
            items: [
              {
                dish: "Premium Main",
                price: Math.max(5, Math.round((comboB + 2) * 0.8)),
              },
              {
                dish: "Drink",
                price: Math.max(
                  1,
                  (comboB + 2) - Math.max(5, Math.round((comboB + 2) * 0.8)),
                ),
              },
            ],
          },
        ],
      };
    });
  };

  const optionA = buildItinerary(0, 0);
  const optionB = buildItinerary(2, stopCount);
  const optionC = buildItinerary(-1, stopCount * 2);

  return [optionA, optionB, optionC].map((itinerary, idx) => ({
    mode: "offline" as const,
    plan_title: ["Balanced Route", "Experience Route", "Budget-Smart Route"][
      idx
    ],
    tagline: `Estimated plan for ${vibeLabel} in ${place}. Tap any stop for full menu details.`,
    itinerary,
    total_estimated_spend: itinerary.reduce(
      (sum, i) => sum + i.estimated_cost_usd,
      0,
    ),
    pro_tip:
      "These stops are pulled from your area. Tap any card to see the real menu and exact prices.",
  }));
}

// ─── Types ───────────────────────────────────────────────────────────────────
// Defined in ./plan-types (imported at top) and re-exported here so existing
// `import { AIPlan } from "@/lib/ai-planner"` call-sites keep working.

export type { MealItem, MealOption, ItineraryItem, AIPlan, AIPlansResponse };
export type { ItineraryPlanSkeleton };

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

async function buildVenueContext(location?: string): Promise<string> {
  // ── Step 1: single query — top 20 food venues, location-aware ───────────────
  // Keep the limit small (20) so the follow-up menu queries stay fast.
  // If a location is given we try an ilike match first; if that returns
  // nothing we re-use the same 20-row global result (no extra round-trip).
  const restaurantsData = [...(await getVenueFeed())]
    .sort((a, b) => (b.review_count ?? 0) - (a.review_count ?? 0))
    .slice(0, 20);

  let restaurants = restaurantsData as unknown as VenueSummaryRow[];

  // If a location hint is given, prefer venues that mention it in their address.
  // We do this client-side (no extra DB call) since we already have 20 rows.
  if (location && location.trim() && location.toLowerCase() !== "anywhere") {
    const loc = location.trim().toLowerCase();
    const localVenues = restaurants.filter(
      (r) => (r.location ?? "").toLowerCase().includes(loc),
    );
    // Only replace the list if we found some local matches
    if (localVenues.length >= 3) restaurants = localVenues;
  }

  // ── Food-only filter ────────────────────────────────────────────────────────
  const foodVenues = restaurants.filter((r) => isFoodVenue(r.category));
  const topVenues = foodVenues.slice(0, 12); // cap at 12 to keep prompt tight

  if (!topVenues.length) return "No food venue data available.";

  // ── Step 2: fetch menus for all venues in parallel (2 queries, not N) ───────
  const restaurantIds = topVenues
    .map((r) => r.id)
    .filter((id): id is string => id != null);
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
      .filter((cat) => !isNonFoodCategory(cat.name))
      .map((cat) => {
        const entries = itemsByCategory.get(cat.id) ?? [];
        if (entries.length === 0) return null;
        return `  [${cat.name}]\n    ${entries.slice(0, 8).join("\n    ")}`;
      })
      .filter(Boolean)
      .join("\n");
  };

  const venueBlocks = topVenues
    .map((r: VenueSummaryRow) => {
      const menuText = buildMenuText(r.id ?? "");
      if (!menuText.trim()) return null;
      return `--- ${r.name} ---
Address: ${r.location ?? "Harare"}
Category: ${r.category ?? "Restaurant"}
Rating: ${r.rating ?? "N/A"}/5 (${r.review_count ?? 0} reviews)
Menu:
${menuText}`;
    })
    .filter(Boolean)
    .join("\n\n");

  return venueBlocks || "No food venue data available.";
}

// ─── AI Planner ──────────────────────────────────────────────────────────────

/** Occasion/dietary context (e.g. gathered by the concierge) forwarded to the
 *  composeItineraries prompt so meal combos + copy can respect it. */
export interface PlanContext {
  occasion?: string | null;
  dietary?: string | null;
  notes?: string | null;
  /** Meal being planned ("breakfast" | "lunch" | "dinner" | "supper" | ...). */
  mealType?: string | null;
  /** Drink preference for drinks-led outings (e.g. "alcoholic — beers", "no alcohol"). */
  drinks?: string | null;
  /** Concierge drill-down only: venue names Tari designated as activity stops.
   *  Client-side (venue selection) — never sent to the edge function. */
  activityVenueNames?: string[];
  /** Hard radius drawn on the map tab. Client-side (venue selection) — never
   *  sent to the edge function. */
  near?: { lat: number; lng: number; radiusKm: number };
}

/** Called with the finished deterministic plans the moment venue selection lands,
 *  before the AI compose pass. Fires at most once, and never for the offline
 *  fallback (that path is already instant). */
export type PlanDraftHandler = (draft: {
  plans: AIPlan[];
  skeletons: ItineraryPlanSkeleton[];
}) => void;

async function _selectAndCompose(
  budget: number,
  vibe: string,
  location: string,
  transport: string,
  people: number,
  stops: number,
  cuisine: string | undefined,
  activity: string | undefined,
  excludedVenueNames: string[] | undefined,
  pinnedVenueNames?: string[],
  context?: PlanContext,
  onDraft?: PlanDraftHandler,
): Promise<{ plans: AIPlan[]; skeletons: ItineraryPlanSkeleton[] }> {
  const cuisines = parseTagCsv(cuisine);
  const activities = parseTagCsv(activity);
  const mealType = context?.mealType?.trim().toLowerCase() || undefined;

  let skeletons: ItineraryPlanSkeleton[] = [];
  let selectionTimedOut = false;
  let selectionTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    const selectionTimeout = new Promise<ItineraryPlanSkeleton[]>((resolve) => {
      selectionTimer = setTimeout(() => { selectionTimedOut = true; resolve([]); }, 12000);
    });
    skeletons = await Promise.race([
      selectItineraryVenues({
        budget, vibe, cuisines, activities, people, stops, excludedVenueNames, location, pinnedVenueNames, mealType,
        pinnedActivityVenueNames: context?.activityVenueNames,
        near: context?.near,
      }),
      selectionTimeout,
    ]);
  } catch (err) {
    const msg = String((err as { message?: string })?.message ?? "").toLowerCase();
    const isNetworkError =
      msg.includes("failed to fetch") ||
      msg.includes("network request failed") ||
      msg.includes("networkerror") ||
      err instanceof TypeError;
    if (isNetworkError) {
      throw new Error("CONNECTIVITY_NO_INTERNET");
    }
    warnPlannerOnce("selection-failed", "[ai-planner] venue selection failed", err);
  } finally {
    clearTimeout(selectionTimer);
  }

  if (!skeletons.length) {
    if (selectionTimedOut) {
      throw new Error("CONNECTIVITY_POOR");
    }
    // The offline builder knows nothing about the radius, so falling back to it
    // would hand back city-wide plans under a "within 3 km" promise. Empty pool
    // inside a drawn radius is a real answer: nothing here, widen it.
    if (context?.near) {
      throw new Error("RADIUS_EMPTY");
    }
    return { plans: buildOfflinePlans(budget, people, stops, vibe, location), skeletons: [] };
  }

  const deterministicPlans = skeletons.map((s) => skeletonToPlan(s, mealType));

  // Pure-algorithm mode: these plans are already complete — venues, prices,
  // combos and budget fit are all code-owned. Return before `onDraft` rather
  // than after: nothing follows to polish, so firing a draft identical to the
  // result would just re-render the list twice. Callers treat "no draft" as the
  // instant path and celebrate on the return value (see app/(tabs)/plan.tsx).
  if (!AI_PLANNER_ENABLED) {
    return {
      plans: sanitisePlansPreservingIndex(deterministicPlans, deterministicPlans),
      skeletons,
    };
  }

  // One edge call PER plan option, in parallel. A combined 3-plan call routinely
  // blew the edge function's 150s wall clock (504) once combos became party-sized
  // — per-plan calls are fast, and one plan's failure no longer sinks the others.
  const composeOne = async (
    skeleton: ItineraryPlanSkeleton,
  ): Promise<AiComposeOption | null> => {
    try {
      // Bound the edge call: curate-vibe's internal retries can ride toward its
      // 150s wall clock — eventually give up and let the deterministic plan
      // stand. Measured: a legit compose takes ~35-55s (worse cold), so 120s
      // only cuts genuine hangs, never a slow-but-real generation.
      let composeTimer: ReturnType<typeof setTimeout> | undefined;
      const raced = await Promise.race([
        supabase.functions.invoke("curate-vibe", {
          body: {
            action: "composeItineraries",
            people,
            budget,
            vibe,
            cuisine: cuisine ?? "",
            activity: activity ?? "",
            location: location ?? "",
            transport: transport ?? "",
            occasion: context?.occasion ?? "",
            dietary: context?.dietary ?? "",
            notes: context?.notes ?? "",
            mealType: mealType ?? "",
            drinks: context?.drinks ?? "",
            plans: [toEdgeSkeleton(skeleton)],
          },
        }),
        new Promise<null>((resolve) => {
          composeTimer = setTimeout(() => resolve(null), 120000);
        }),
      ]);
      clearTimeout(composeTimer);
      if (!raced) {
        warnPlannerOnce("compose-timeout", "[ai-planner] AI compose timed out, using deterministic plans");
        return null;
      }
      const { data, error } = raced;
      const options = (data?.data as AIPlansResponse | undefined)?.options;
      if (!error && Array.isArray(options) && options.length) {
        return options[0] as AiComposeOption;
      }
    } catch (err) {
      warnPlannerOnce(
        "compose-failed",
        "[ai-planner] AI compose unavailable, using deterministic plans",
        err,
      );
    }
    return null;
  };

  // The deterministic plans are already complete and valid — venues, prices and
  // budget fit are all code-owned. Hand them over now so the user can read and
  // pick a night immediately; the AI pass below only rewrites copy and combos,
  // and takes ~35-55s to do it. Same array indices, so a selection made against
  // the draft still points at the same night once the polish lands.
  onDraft?.({
    plans: sanitisePlansPreservingIndex(deterministicPlans, deterministicPlans),
    skeletons,
  });

  resetComboStats();
  const aiOptions = await Promise.all(skeletons.map(composeOne));
  const enhanced = aiOptions.some(Boolean)
    ? mergeAiIntoSkeletons(skeletons, aiOptions, people, mealType)
    : null;

  const finalPlans = enhanced ?? deterministicPlans;
  // NB: when `enhanced` is null this sanitises deterministic plans, so any
  // `discarded` here is not the model's fault. `callsFailed === skeletons.length`
  // with `seen === 0` is the tell.
  reportComboStats("generate");
  return {
    plans: sanitisePlansPreservingIndex(finalPlans, deterministicPlans),
    skeletons,
  };
}

export async function generateAIPlans(
  budget: number,
  vibe: string,
  location: string,
  transport: string,
  people: number = 2,
  stops: number = 2,
  cuisine?: string,
  activity?: string,
  excludedVenueNames?: string[],
  pinnedVenueNames?: string[],
  context?: PlanContext,
  onDraft?: PlanDraftHandler,
): Promise<AIPlan[]> {
  // ── Quota check ──────────────────────────────────────────────────────────
  let quotaSource = "free_quota";
  let userId: string | undefined;
  try {
    // getSession() is a local read; getUser() is a round trip to the auth
    // server, and the RPCs only need the id.
    const {
      data: { session },
    } = await supabase.auth.getSession();
    userId = session?.user?.id;

    // Pure-algorithm mode calls no model, so it spends no credit — don't check
    // a quota it can't consume, or an out-of-credits user gets locked out of
    // plans that cost nothing to make.
    if (userId && AI_PLANNER_ENABLED) {
      const { data: quota } = await supabase.rpc("check_ai_plan_quota", {
        p_user_id: userId,
      });

      const q = quota as Record<string, unknown> | null;
      if (q && !q.allowed) {
        throw new Error(
          "You're out of AI credits for today — your allowance refills at midnight.",
        );
      }
      if (q?.source) quotaSource = String(q.source);
    }
  } catch (err) {
    // Re-throw quota errors, but swallow network issues (let the edge function handle it)
    if (
      String((err as { message?: string })?.message ?? "").includes(
        "out of AI credits",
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

  const { plans } = await _selectAndCompose(
    budget, vibe, location, transport, people, stops, cuisine, activity, excludedVenueNames, pinnedVenueNames, context, onDraft,
  );

  // ── Increment usage after a successful generation ──
  // Fire-and-forget: bookkeeping must not gate rendering the finished plans.
  if (userId && AI_PLANNER_ENABLED) {
    const args = {
      p_user_id: userId,
      p_source: quotaSource === "subscription" ? "subscription" : quotaSource,
    };
    void (async () => {
      try {
        await supabase.rpc("increment_ai_plan_usage", args);
      } catch {
        // Non-critical — don't fail the plan generation
      }
    })();
  }

  return plans;
}

export async function generateAIPlansWithSkeletons(
  budget: number,
  vibe: string,
  location: string,
  transport: string,
  people: number = 2,
  stops: number = 2,
  cuisine?: string,
  activity?: string,
  excludedVenueNames?: string[],
  context?: PlanContext,
  onDraft?: PlanDraftHandler,
): Promise<{ plans: AIPlan[]; skeletons: ItineraryPlanSkeleton[] }> {
  let quotaSource = "free_quota";
  let userId: string | undefined;
  try {
    // getSession() is a local read; getUser() is a round trip to the auth
    // server, and the RPCs only need the id.
    const {
      data: { session },
    } = await supabase.auth.getSession();
    userId = session?.user?.id;

    // Pure-algorithm mode calls no model, so it spends no credit — don't check
    // a quota it can't consume, or an out-of-credits user gets locked out of
    // plans that cost nothing to make.
    if (userId && AI_PLANNER_ENABLED) {
      const { data: quota } = await supabase.rpc("check_ai_plan_quota", {
        p_user_id: userId,
      });

      const q = quota as Record<string, unknown> | null;
      if (q && !q.allowed) {
        throw new Error(
          "You're out of AI credits for today — your allowance refills at midnight.",
        );
      }
      if (q?.source) quotaSource = String(q.source);
    }
  } catch (err) {
    if (
      String((err as { message?: string })?.message ?? "").includes(
        "out of AI credits",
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

  const result = await _selectAndCompose(
    budget, vibe, location, transport, people, stops, cuisine, activity, excludedVenueNames, undefined, context, onDraft,
  );

  // Fire-and-forget: bookkeeping must not gate rendering the finished plans.
  if (userId && AI_PLANNER_ENABLED) {
    const args = {
      p_user_id: userId,
      p_source: quotaSource === "subscription" ? "subscription" : quotaSource,
    };
    void (async () => {
      try {
        await supabase.rpc("increment_ai_plan_usage", args);
      } catch {
        // Non-critical
      }
    })();
  }

  return result;
}

/**
 * Re-roll the parts of a skeleton a reshuffle is supposed to change.
 *
 * `selectItineraryVenues` shuffles each venue's menu and builds the deterministic
 * fallback combos ONCE, then freezes them into the skeleton. Reshuffling off that
 * frozen skeleton resent a byte-identical payload — and DeepSeek's json-mode
 * blank is sticky per identical input (see the compose retry in curate-vibe), so
 * a reshuffle often blanked and silently fell back — while every AI combo the
 * merge rejects swaps in `fallbackMealOptions[ci]`, i.e. the exact set already on
 * screen. Same input, same output: the button looked broken.
 *
 * Venues, order, times and budgets stay untouched — only the menu order the model
 * sees and the fallback sets are rebuilt.
 *
 * Exported for unit testing.
 */
export function reshuffleSkeleton(
  skeleton: ItineraryPlanSkeleton,
  people: number,
  mealType?: string | null,
  /** Cuisine/craving chips — same dish bias the first generation applied, so a
   *  reshuffle doesn't quietly drop back to an un-filtered menu. */
  tags: string[] = [],
): ItineraryPlanSkeleton {
  const evening = /^(dinner|supper)$/.test(String(mealType ?? "").trim().toLowerCase());
  return {
    ...skeleton,
    stops: skeleton.stops.map((s) => {
      if (s.isActivity || !s.menuItems.length) return s;
      const items = shuffled(s.menuItems, Math.random);
      const excludeHot = evening && s.role !== "dessert" && s.role !== "cafe";
      const fallbackMealOptions = buildStopCombos(
        items, s.stopBudget, new Set<string>(), Math.random, people, excludeHot,
        dishesMatchingTags(items, tags),
      );
      // A menu too thin to rebuild keeps the original sets rather than none.
      return { ...s, menuItems: items, fallbackMealOptions: fallbackMealOptions.length ? fallbackMealOptions : s.fallbackMealOptions };
    }),
  };
}

export async function reshufflePlanMeals(
  skeleton: ItineraryPlanSkeleton,
  params: {
    people: number;
    budget: number;
    vibe: string;
    cuisine: string;
    activity: string;
    location: string;
    transport: string;
    previousPlan?: AIPlan;
    context?: PlanContext;
  },
): Promise<AIPlan> {
  // ANCHORS only. Listing every dish (water, sadza, a beer) made "don't reuse
  // these" unsatisfiable on a small menu — the model then answered with
  // drink-only or under-portioned sets, which the merge replaced with the same
  // deterministic fallbacks the user was already looking at.
  const previousDishes = params.previousPlan
    ? Array.from(
        new Set(
          params.previousPlan.itinerary.flatMap((stop) =>
            (stop.meal_options ?? []).flatMap((combo) =>
              (combo.items ?? [])
                .map((it) => it.dish.trim())
                .filter((dish) => dish && isAnchorDish(dish)),
            ),
          ),
        ),
      )
    : [];

  const rerolled = reshuffleSkeleton(
    skeleton, params.people, params.context?.mealType, parseTagCsv(params.cuisine),
  );
  const base = skeletonToPlan(rerolled, params.context?.mealType);
  // Pure-algorithm mode: `reshuffleSkeleton` already re-rolled the menu order
  // and rebuilt every combo off it, so `base` IS the new shuffle. Return it
  // instead of falling through to the "couldn't shuffle" throw below — that
  // message exists for a failed model call, and there was no call.
  if (!AI_PLANNER_ENABLED) return base;
  resetComboStats();
  try {
    // Same 120s bound as the generate path: the edge function's own retries can
    // ride toward its 150s wall clock, and the shimmer spinning that long is
    // indistinguishable from a dead button.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const raced = await Promise.race([
      supabase.functions.invoke("curate-vibe", {
        body: {
          action: "composeItineraries",
          people: params.people,
          budget: params.budget,
          vibe: params.vibe,
          cuisine: params.cuisine,
          activity: params.activity,
          location: params.location,
          transport: params.transport,
          occasion: params.context?.occasion ?? "",
          dietary: params.context?.dietary ?? "",
          notes: params.context?.notes ?? "",
          mealType: params.context?.mealType?.trim().toLowerCase() ?? "",
          drinks: params.context?.drinks ?? "",
          plans: [toEdgeSkeleton(rerolled)],
          previousDishes,
        },
      }),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), 120000); }),
    ]);
    clearTimeout(timer);
    const { data, error } = raced ?? { data: undefined, error: new Error("timeout") };
    const options = (data?.data as AIPlansResponse | undefined)?.options;
    if (!error && Array.isArray(options) && options.length) {
      const merged = mergeAiIntoSkeletons([rerolled], options as AiComposeOption[], params.people, params.context?.mealType);
      if (merged.length) {
        const sanitised = sanitiseAIPlans(merged);
        if (sanitised.length) return sanitised[0];
        return merged[0];
      }
    }
  } catch (err) {
    warnPlannerOnce("reshuffle-failed", "[ai-planner] reshuffle failed", err);
  } finally {
    // finally, not after the try — every success path returns from inside it.
    reportComboStats("reshuffle");
  }
  // A reshuffle already has a finished AI plan on screen: swapping it for the
  // deterministic sets is a silent downgrade the user didn't ask for. Keep what
  // they have and say the shuffle failed — the caller shows the message.
  if (params.previousPlan) {
    throw new Error("Couldn't shuffle the meals just now — give it another go.");
  }
  return base;
}

// ─── Skeleton → AIPlan conversion + AI merge ─────────────────────────────────

const ITINERARY_TIMES = ["18:00", "19:30", "21:00", "22:30", "23:45"];

// A lunch plan scheduled at 18:00 reads broken — pick stop times by meal.
const TIMES_BY_MEAL: Record<string, string[]> = {
  breakfast: ["08:30", "10:00", "11:15", "12:30", "13:45"],
  brunch: ["10:30", "12:00", "13:30", "15:00", "16:30"],
  lunch: ["12:30", "14:00", "15:30", "17:00", "18:30"],
};
function stopTimesFor(mealType?: string | null): string[] {
  return TIMES_BY_MEAL[String(mealType ?? "").trim().toLowerCase()] ?? ITINERARY_TIMES;
}

interface AiComposeOption {
  plan_title?: string;
  tagline?: string;
  pro_tip?: string;
  stops?: Array<{
    activity?: string;
    meal_options?: Array<{
      combo_name?: string;
      items?: Array<{ dish?: unknown; price?: unknown; qty?: unknown }>;
    }>;
  }>;
}

/** Split a lowercase CSV tag param ("indian,thai") into clean keys. */
function parseTagCsv(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** Flag items that push a combo past the per-stop budget (over-budget = is_extra).
 *  Line cost is unit price × qty. */
function applyBudgetFlags(
  items: { dish: string; price: number; qty?: number }[],
  stopBudget: number,
): MealItem[] {
  let cumulative = 0;
  return items.map((it) => {
    cumulative += itemLineTotal(it);
    return {
      dish: it.dish,
      price: it.price || 0,
      qty: it.qty,
      is_extra: cumulative > stopBudget,
    };
  });
}

/** Build a complete, valid AIPlan from a deterministic skeleton (no AI needed). */
function skeletonToPlan(skeleton: ItineraryPlanSkeleton, mealType?: string | null): AIPlan {
  const times = stopTimesFor(mealType);
  const itinerary: ItineraryItem[] = skeleton.stops.map((s, idx) => {
    const cheapest = s.fallbackMealOptions.length
      ? Math.min(...s.fallbackMealOptions.map((c) => c.combo_total))
      : s.stopBudget;
    const overBudget =
      !s.isActivity && s.fallbackMealOptions.length > 0 && cheapest > s.stopBudget;
    return {
      time: times[idx] ?? times[times.length - 1],
      activity: s.isActivity
        ? `${s.roleLabel} at ${s.restaurant.name}`
        : `Dine at ${s.restaurant.name} (${s.roleLabel})`,
      location: `${s.restaurant.name} · ${s.restaurant.location}`,
      // Activity stops price off their ticket option too; with no ticket the
      // stopBudget is 0, so an unpriced activity adds nothing to the total.
      estimated_cost_usd: Math.round(cheapest),
      meal_options: s.fallbackMealOptions,
      is_activity: s.isActivity,
      over_budget: overBudget,
      stop_budget: s.stopBudget,
      cost_note: s.costNote,
      promo: s.promo,
      venue_tags: ((s.isActivity ? s.restaurant.activities : s.restaurant.cuisines) ?? []).slice(0, 3),
    };
  });
  const total = itinerary.reduce((sum, it) => sum + (it.estimated_cost_usd ?? 0), 0);
  return {
    plan_title: skeleton.title,
    tagline: skeleton.tagline,
    itinerary,
    total_estimated_spend: total,
    pro_tip: "Prices are estimates from each venue's menu — confirm on arrival.",
    mode: "offline",
  };
}

/** How many menu items reach the model per stop. */
const MENU_SLICE = 24;

/**
 * Pick the items the model actually needs to obey its own pairing rules. A flat
 * `slice(0, 14)` of a shuffled menu regularly sent 14 mains and no starch, or no
 * drink at all — the model then had to break a rule to answer. This fills a
 * quota per course first, then tops up with whatever's left.
 */
function menuSliceForPrompt(items: PlanMenuItem[]): PlanMenuItem[] {
  const quotas: Array<[ItemRole[], number]> = [
    [["plate", "grill", "relish"], 12],
    [["staple"], 3],
    [["side", "starter"], 3],
    [["drink"], 5],
    [["dessert"], 1],
  ];
  const picked: PlanMenuItem[] = [];
  const taken = new Set<PlanMenuItem>();
  for (const [roles, n] of quotas) {
    for (const it of items) {
      if (picked.length >= MENU_SLICE || taken.has(it)) continue;
      if (!roles.includes(classifyItem(it))) continue;
      picked.push(it);
      taken.add(it);
      if (picked.filter((p) => roles.includes(classifyItem(p))).length >= n) break;
    }
  }
  for (const it of items) {
    if (picked.length >= MENU_SLICE) break;
    if (!taken.has(it)) picked.push(it);
  }
  return picked;
}

/** Compact a skeleton into the payload the edge function composes meals/copy for. */
function toEdgeSkeleton(skeleton: ItineraryPlanSkeleton) {
  return {
    variant: skeleton.variant,
    title: skeleton.title,
    tagline: skeleton.tagline,
    stops: skeleton.stops.map((s, index) => ({
      index,
      role: s.roleLabel,
      isActivity: s.isActivity,
      venue: s.restaurant.name,
      location: s.restaurant.location,
      stopBudget: s.stopBudget,
      // Already sanitised in selectItineraryVenues; the edge function labels it
      // as venue-authored data rather than instructions.
      promo: s.promo,
      // Activity stops send their ticket line (never the venue's food menu) so
      // the model's one-line copy can't contradict the price we display.
      items: s.isActivity
        ? s.fallbackMealOptions.flatMap((c) => c.items).map((it) => ({ name: it.dish, price: it.price, type: "ticket" }))
        : menuSliceForPrompt(s.menuItems).map((it) => ({
            name: it.name,
            price: it.price,
            // The venue's own section beats item_type, which defaults to "main".
            type: it.category ?? it.type,
          })),
    })),
  };
}

/** True when a combo still has at least one real food item (not just drinks).
 *  Name-based: catches espresso/tea/beer-only combos, not just water/soda. */
function comboHasAnchor(items: MealItem[]): boolean {
  return items.some((it) => !looksLikeDrinkName(it.dish));
}

/** Lowercased, trimmed dish names of a combo (for cross-combo de-duplication). */
function comboDishKeys(combo: MealOption): string[] {
  return (combo.items ?? [])
    .map((it) => it.dish.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Guarantee no ANCHOR dish repeats across a single stop's meal options. Drinks,
 * staples and sides may repeat: menus rarely list three separate starches, and
 * stripping the sadza out of the third set is exactly how a combo ends up as a
 * bare grill. Repeated anchors are dropped; if that strips a set of its anchor —
 * or leaves fewer food portions than people to feed — the deterministic fallback
 * combo for that slot is used instead, so the user always sees complete,
 * genuinely different sets.
 */
function dedupeStopMealOptions(
  combos: MealOption[],
  fallback: MealOption[],
  budget: number,
  people: number,
  enforceFoodCoverage = true,
): MealOption[] {
  const keyOf = (dish: string) => dish.trim().toLowerCase();
  const used = new Set<string>(); // anchor dishes only
  const markUsed = (option: MealOption) => {
    for (const it of option.items) {
      if (isAnchorDish(it.dish)) used.add(keyOf(it.dish));
    }
  };
  const foodPortions = (items: MealItem[]) =>
    items.reduce((s, it) => s + (looksLikeDrinkName(it.dish) ? 0 : itemQty(it)), 0);
  // A shared platter/board feeds the table at qty 1 — portion math can't see that.
  const hasPlatter = (items: MealItem[]) =>
    items.some((it) => !looksLikeDrinkName(it.dish) && /platter|board|sharer|sharing/i.test(it.dish));
  // Every person needs their own plate at a MAIN meal (the "one burger for a
  // table of three" bug). At a dessert/nightcap/drinks stop, sharing a fondant
  // or a bar platter is a normal order — only require an anchor exists there.
  const coversParty = (items: MealItem[]) =>
    !enforceFoodCoverage || foodPortions(items) >= people || hasPlatter(items);
  _comboStats.seen += combos.length;
  return combos.map((combo, ci) => {
    // Drink-only AI combo (no food anchor) or one delivered under-portioned
    // (one burger for a table of three, straight from the model) — replace
    // with the complete deterministic set for this slot instead.
    if (!comboHasAnchor(combo.items) || !coversParty(combo.items)) {
      // Counts as a rejection whether or not a fallback existed to swap in —
      // the measurement is "did the model produce a usable combo", and a missing
      // fallback means a bad combo reached the user, not that the AI succeeded.
      _comboStats.replaced += 1;
      const swap = fallback[ci] ?? combo;
      markUsed(swap);
      return swap;
    }
    const fresh = combo.items.filter(
      (it) => !isAnchorDish(it.dish) || !used.has(keyOf(it.dish)),
    );
    let next: MealOption;
    if (fresh.length === combo.items.length) {
      next = combo; // nothing repeated — keep as-is
    } else if (comboHasAnchor(fresh) && coversParty(fresh)) {
      const items = applyBudgetFlags(
        fresh.map((it) => ({ dish: it.dish, price: it.price, qty: it.qty })),
        budget,
      );
      next = {
        combo_name: combo.combo_name,
        items,
        combo_total: comboTotal(items),
      };
    } else {
      // De-duping gutted the combo (lost its anchor, or can no longer feed the
      // whole party) — swap in the unique deterministic fallback.
      _comboStats.replaced += 1;
      next = fallback[ci] ?? combo;
    }
    markUsed(next);
    return next;
  });
}

/** Overlay AI combos + copy onto skeletons; venues/order/times stay code-owned.
 *  A null entry (that plan's compose call failed) keeps its deterministic base.
 *  Exported for unit testing (see tests/lib/combo-stats.test.ts). */
export function mergeAiIntoSkeletons(
  skeletons: ItineraryPlanSkeleton[],
  aiOptions: Array<AiComposeOption | null>,
  people: number,
  mealType?: string | null,
): AIPlan[] {
  return skeletons.map((skeleton, i) => {
    const ai = aiOptions[i];
    const base = skeletonToPlan(skeleton, mealType);
    if (!ai || !Array.isArray(ai.stops)) {
      _comboStats.callsFailed += 1;
      return base;
    }

    const itinerary = base.itinerary.map((stop, j) => {
      const aiStop = ai.stops?.[j];
      const skelStop = skeleton.stops[j];
      if (!aiStop) return stop;
      if (skelStop?.isActivity) {
        return { ...stop, activity: aiStop.activity?.trim() || stop.activity };
      }
      const budget = skelStop?.stopBudget ?? stop.estimated_cost_usd;
      const cleaned: MealOption[] = (aiStop.meal_options ?? [])
        .filter((c) => Array.isArray(c.items) && c.items.length)
        .map((c) => {
          // Fold model output first: duplicate "portion per person" lines
          // collapse into one qty line even if the model ignored the qty schema.
          const folded = foldDuplicateItems(
            (c.items ?? []).map((it) => ({
              dish: String(it.dish ?? ""),
              price: Number(it.price) || 0,
              qty: itemQty({ qty: Number(it.qty) }),
            })),
          );
          const items = applyBudgetFlags(folded, budget);
          return {
            combo_name: c.combo_name?.trim() || "Combo",
            items,
            combo_total: comboTotal(items),
          };
        });
      // Per-person food coverage matters at a main meal; dessert/nightcap/
      // drinks stops legitimately share (a fondant, a bar platter).
      const role = String(skelStop?.role ?? "").toLowerCase();
      const enforceFoodCoverage = role === "dinner" || role === "lunch";
      // cleaned === [] never reaches dedupe, so it would be invisible to `seen` —
      // count it separately or a model returning nothing looks like a clean run.
      if (!cleaned.length) _comboStats.stopsEmpty += 1;
      const deduped = cleaned.length
        ? dedupeStopMealOptions(cleaned, skelStop?.fallbackMealOptions ?? [], budget, people, enforceFoodCoverage)
        : cleaned;
      const meal_options = deduped.length ? deduped : stop.meal_options;
      const cheapest = meal_options.length
        ? Math.min(...meal_options.map((c) => c.combo_total))
        : stop.estimated_cost_usd;
      return {
        ...stop,
        activity: aiStop.activity?.trim() || stop.activity,
        meal_options,
        estimated_cost_usd: Math.round(cheapest),
        over_budget: deduped.length ? cheapest > budget : stop.over_budget,
      };
    });

    const total = itinerary.reduce((sum, it) => sum + (it.estimated_cost_usd ?? 0), 0);
    return {
      plan_title: ai.plan_title?.trim() || base.plan_title,
      tagline: ai.tagline?.trim() || base.tagline,
      itinerary,
      total_estimated_spend: total,
      pro_tip: ai.pro_tip?.trim() || base.pro_tip,
      mode: "live",
    };
  });
}

// ─── Post-processing validator ────────────────────────────────────────────────

/**
 * Sanitises AI-generated plans by:
 *  1. Removing individual non-food dish items from combos
 *  2. Removing combos that become empty or invalid after item removal
 *  3. Removing itinerary stops that have no valid combos remaining
 *  4. Removing whole plans that drop below 1 stop after sanitisation
 *
 * Returns the cleaned-up plans. If nothing survives the filter the caller
 * should fall back to buildOfflinePlans.
 */
function sanitiseAIPlans(plans: AIPlan[]): AIPlan[] {
  const cleaned: AIPlan[] = [];

  for (const plan of plans) {
    const cleanedItinerary: ItineraryItem[] = [];

    for (const stop of plan.itinerary ?? []) {
      // Activity stops (cinema, bowling, …) carry a code-owned ticket option, not
      // model output — keep as-is, the food filters below would strip it.
      if (stop.is_activity) {
        cleanedItinerary.push(stop);
        continue;
      }
      const cleanedOptions: MealOption[] = [];

      for (const option of stop.meal_options ?? []) {
        // Remove any items that look like non-food products
        const foodItems = (option.items ?? []).filter(
          (item) => !isNonFoodDish(item.dish)
        );

        if (foodItems.length === 0) {
          // Entire combo was non-food — discard it
          _comboStats.discarded += 1;
          warnPlannerOnce(
            `sanitise-combo-empty-${plan.plan_title}-${option.combo_name}`,
            `[ai-planner] discarded non-food combo: "${option.combo_name}" at "${stop.location}"`,
          );
          continue;
        }

        // Validate the remaining items form a sensible meal: at least one item
        // that isn't a beverage. Drink-only combos (espresso ×3, teas + water)
        // are never shown, regardless of how many drinks they bundle.
        if (!comboHasAnchor(foodItems)) {
          _comboStats.discarded += 1;
          warnPlannerOnce(
            `sanitise-combo-noanchor-${plan.plan_title}-${option.combo_name}`,
            `[ai-planner] discarded drink-only combo: "${option.combo_name}"`,
          );
          continue;
        }

        // Recalculate combo total from surviving items (line total = price × qty)
        const cleanTotal = comboTotal(foodItems);
        cleanedOptions.push({
          ...option,
          items: foodItems,
          combo_total: cleanTotal > 0 ? cleanTotal : option.combo_total,
        });
      }

      if (cleanedOptions.length === 0) {
        // This stop has no valid meal combos — skip it
        warnPlannerOnce(
          `sanitise-stop-no-combos-${stop.location}`,
          `[ai-planner] dropped stop "${stop.location}" — no valid meal combos`,
        );
        continue;
      }

      cleanedItinerary.push({ ...stop, meal_options: cleanedOptions });
    }

    if (cleanedItinerary.length === 0) {
      // Whole plan is empty after sanitisation
      warnPlannerOnce(
        `sanitise-plan-empty-${plan.plan_title}`,
        `[ai-planner] dropped plan "${plan.plan_title}" — no valid stops`,
      );
      continue;
    }

    // Recalculate total spend from surviving stops
    const cleanTotal = cleanedItinerary.reduce(
      (sum, s) => sum + (s.estimated_cost_usd ?? 0),
      0,
    );

    cleaned.push({
      ...plan,
      itinerary: cleanedItinerary,
      total_estimated_spend: cleanTotal > 0 ? cleanTotal : plan.total_estimated_spend,
    });
  }

  return cleaned;
}

/** Sanitise without ever shrinking the array: a plan the filter guts is replaced
 *  by its deterministic counterpart instead of vanishing.
 *
 *  Callers index `skeletons` by *plan* index — `reshuffleMeals` does
 *  `skeletons[selectedIndex]`, and the draft→polish swap relies on index i
 *  meaning the same night before and after. A dropped plan silently shifts every
 *  index after it, so the arrays must stay parallel.
 *
 *  Exported for unit testing. */
export function sanitisePlansPreservingIndex(
  plans: AIPlan[],
  fallbacks: AIPlan[],
): AIPlan[] {
  return plans.map((p, i) => sanitiseAIPlans([p])[0] ?? fallbacks[i] ?? p);
}

// ─── Retry helper ──────────────────────────────────────────────────────────────

/** FunctionsHttpError's own .message is a generic "non-2xx" string; the edge
 *  function's safe message (rate limit, AI provider status) is in the body. */
export async function edgeErrorMessage(error: unknown): Promise<string> {
  const context = (error as { context?: Response })?.context;
  const body = await context?.json().catch(() => null);
  return body?.error ?? (error as Error)?.message ?? "Edge function error";
}

/** Retrying a spent balance or a tripped rate limit just triples the wait and
 *  hammers the edge — only transient failures are worth another attempt. */
export const isPermanentEdgeError = (err: unknown) =>
  /AI provider error|rate limit/i.test(String((err as Error)?.message ?? ""));

async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 1000,
): Promise<T> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === maxAttempts || isPermanentEdgeError(err)) throw err;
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

const comboCacheKey = (
  restaurantName: string,
  budget: number,
  people: number,
  mealType: string,
) => `@combos_v1_${restaurantName}_${budget}_${people}_${mealType}`;

/** In-flight plain requests, so a prefetch and a tap share one edge call. */
const comboInFlight = new Map<string, Promise<MealOption[]>>();

async function readComboCache(key: string): Promise<MealOption[] | null> {
  try {
    const { default: AsyncStorage } =
      await import("@react-native-async-storage/async-storage");
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const { ts, data } = JSON.parse(raw);
    return Date.now() - ts < COMBO_CACHE_TTL_MS ? (data as MealOption[]) : null;
  } catch {
    return null; // cache miss — ok
  }
}

/** Fold duplicate portion lines into qty lines and recompute totals — model
 *  output may still list portions one by one, and the warmed rows in
 *  `venue_combo_cache` are stored exactly as the model returned them. */
function normalizeCombos(raw: MealOption[]): MealOption[] {
  return raw.map((c) => {
    const items = foldDuplicateItems(
      (c.items ?? []).map((it) => ({
        dish: String(it.dish ?? ""),
        price: Number(it.price) || 0,
        qty: itemQty({ qty: Number(it.qty) }),
        is_extra: Boolean(it.is_extra),
      })),
    );
    return { combo_name: c.combo_name, items, combo_total: comboTotal(items) };
  });
}

/**
 * Combos the cron warmer already generated for this venue at this table shape
 * (see supabase/functions/warm-combos). A hit turns a ~20s LLM call into one
 * indexed read. Only the default grid is warmed — anything else misses and
 * generates live, and a missing table (migration not applied) misses too.
 */
async function readServerCombos(
  restaurantName: string,
  budget: number,
  people: number,
): Promise<MealOption[] | null> {
  try {
    // `as any`: venue_combo_cache post-dates lib/database.types.ts — same
    // escape hatch as lib/promos.ts until the types are regenerated.
    const { data } = await (supabase as any)
      .from("venue_combo_cache")
      .select("combos, restaurants!inner(name)")
      .eq("budget", budget)
      .eq("people", people)
      .ilike("restaurants.name", restaurantName)
      .limit(1)
      .maybeSingle();

    const combos = data?.combos;
    return Array.isArray(combos) && combos.length > 0
      ? normalizeCombos(combos as MealOption[])
      : null;
  } catch {
    return null; // no table, no row, offline — all just mean "generate it"
  }
}

async function writeComboCache(key: string, data: MealOption[]): Promise<void> {
  try {
    const { default: AsyncStorage } =
      await import("@react-native-async-storage/async-storage");
    await AsyncStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    /* cache write failure — ok */
  }
}

/**
 * Client-side safety net for repeated dishes (the edge prompt is the primary
 * guard). Drops combos that recycle only already-seen dishes — whether from an
 * earlier "get combos" round (previousCombos) or an earlier combo this round —
 * and trims duplicate dishes from partially-overlapping combos when a food anchor
 * survives. Falls back to the raw list if filtering would leave nothing.
 */
function freshenRestaurantCombos(
  combos: MealOption[],
  previousCombos: MealOption[],
): MealOption[] {
  const seen = new Set<string>(previousCombos.flatMap(comboDishKeys));
  const out: MealOption[] = [];
  for (const combo of combos) {
    const keys = comboDishKeys(combo);
    // Wholly stale combo (every dish already shown) — skip it.
    if (keys.length > 0 && keys.every((k) => seen.has(k))) continue;
    // Trim already-seen dishes, but only if a real meal anchor remains.
    const fresh = combo.items.filter(
      (it) => !seen.has(it.dish.trim().toLowerCase()),
    );
    const next =
      fresh.length < combo.items.length && comboHasAnchor(fresh)
        ? {
            combo_name: combo.combo_name,
            items: fresh,
            combo_total: comboTotal(fresh),
          }
        : combo;
    for (const it of next.items) seen.add(it.dish.trim().toLowerCase());
    out.push(next);
  }
  return out.length ? out : combos;
}

/**
 * Venue combos built from the menu alone, with the same builder the planner's
 * stops use — so the venue page, home tab and map produce meals exactly the way
 * the plan tab does. Used when AI_PLANNER_ENABLED is off.
 *
 * `preselectedItems` is a bias, not a filter (see `buildStopCombos`), matching
 * the edge prompt's "include these items if possible".
 */
async function deterministicVenueCombos(
  restaurantName: string,
  budget: number,
  people: number,
  preselectedItems: string[],
  mealType: string,
): Promise<MealOption[]> {
  const { data: rest } = await supabase
    .from("restaurants")
    .select("id")
    .ilike("name", restaurantName)
    .maybeSingle();
  if (!rest?.id) throw new Error("No menu data available for this restaurant.");

  const items = (await getMenuItemsForRestaurants([rest.id])).get(rest.id) ?? [];
  if (!items.length)
    throw new Error("No menu data available for this restaurant.");

  // Same evening rule the planner applies: no cappuccino with a dinner order.
  const meal = mealType.trim().toLowerCase();
  const excludeHot = meal === "dinner" || meal === "supper";

  const combos = buildStopCombos(
    shuffled(items, Math.random),
    budget,
    new Set<string>(),
    Math.random,
    people,
    excludeHot,
    new Set(preselectedItems.map((n) => n.trim().toLowerCase())),
  );
  // Same message the AI path throws — a menu whose cheapest complete order
  // can't be built at this budget is the same answer either way.
  if (!combos.length) throw new Error("No combos generated. Try a higher budget.");
  return combos;
}

export async function generateRestaurantCombos(
  restaurantName: string,
  budget: number,
  people: number = 2,
  preselectedItems: string[] = [],
  previousCombos: MealOption[] = [],
  mealType: string = "",
): Promise<MealOption[]> {
  // Pure-algorithm mode. Deliberately skips every cache layer below: there's no
  // ~20s edge call left to amortise (this is one query plus local work), the
  // cron-warmed rows in `venue_combo_cache` are model output this mode exists to
  // avoid, and building fresh each time is what makes "get more combos"
  // genuinely re-roll rather than replay a cached set.
  if (!AI_PLANNER_ENABLED) {
    return freshenRestaurantCombos(
      await deterministicVenueCombos(
        restaurantName, budget, people, preselectedItems, mealType,
      ),
      previousCombos,
    );
  }

  const cacheKey = comboCacheKey(restaurantName, budget, people, mealType);
  // A request with no preselection and no reshuffle history is interchangeable
  // with any other for the same key — serve it straight from cache (instant),
  // and share the in-flight promise so prefetch + tap never both hit the edge.
  const shareable = preselectedItems.length === 0 && previousCombos.length === 0;
  const cachedCombos = await readComboCache(cacheKey);
  if (shareable) {
    if (cachedCombos) return cachedCombos;
    const inFlight = comboInFlight.get(cacheKey);
    if (inFlight) return inFlight;
    // Nothing on device — the cron warmer may already have this venue.
    if (!mealType) {
      const warmed = await readServerCombos(restaurantName, budget, people);
      if (warmed) {
        await writeComboCache(cacheKey, warmed);
        return warmed;
      }
    }
  }

  const request = (async () => {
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
          mealType: mealType || "any",
          resolvedName: ctx.name,
          menuContext: ctx.menu,
          preselectedItems,
          previousCombos,
        },
      });

      if (error) throw new Error(await edgeErrorMessage(error));

      const parsed = data?.data as { combos: MealOption[] };
      if (!parsed?.combos?.length)
        throw new Error("No combos generated. Try a higher budget.");
      // Normalise before the freshness filter — it matches on dish lines.
      return freshenRestaurantCombos(
        normalizeCombos(parsed.combos),
        previousCombos,
      );
    });

    // Only plain results are cacheable — a reshuffle or preselection is
    // specific to that session and must not become the default view.
    if (shareable) await writeComboCache(cacheKey, result);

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
  })();

  if (!shareable) return request;
  comboInFlight.set(cacheKey, request);
  try {
    return await request;
  } finally {
    comboInFlight.delete(cacheKey);
  }
}

/**
 * Warm the combo cache for venues the user is likely to open next, in list
 * order, best-effort: a failure just means the tap pays the usual wait.
 *
 * One combo generation is a ~15-25s DeepSeek call, so warming a list one at a
 * time takes minutes and the user taps long before their card is ready — hence
 * the worker pool, sized to cover the home page's five picks in one round.
 * Already-cached venues resolve instantly and just drain the queue. Logs a
 * one-line summary so "is it preloading?" is answerable from the console.
 * ponytail: fixed pool size, no adaptive concurrency — DeepSeek is the bottleneck.
 */
export async function prefetchRestaurantCombos(
  restaurantNames: string[],
  budget: number,
  people: number,
  concurrency = 5,
): Promise<void> {
  // Nothing to warm in pure-algorithm mode: combos are built on demand and that
  // path skips the cache entirely, so this would fire two queries per venue to
  // fill a cache nobody reads. The tap it was hiding is now instant anyway.
  if (!AI_PLANNER_ENABLED) return;
  const queue = [...restaurantNames];
  const started = Date.now();
  let warmed = 0;
  const worker = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      try {
        await generateRestaurantCombos(name, budget, people);
        warmed++;
      } catch {
        /* best effort */
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(concurrency, queue.length) }, worker),
  );
  console.log(
    `[ai-planner][prefetch] warmed ${warmed}/${restaurantNames.length} venues in ${Math.round((Date.now() - started) / 1000)}s`,
  );
}
