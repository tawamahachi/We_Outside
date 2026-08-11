import { afterEach, describe, expect, it, vi } from "vitest";

import type { ItineraryPlanSkeleton, PlanMenuItem } from "../../lib/restaurants";

/**
 * EXPO_PUBLIC_AI_PLANNER=0 is the "pure algorithm" switch: the plan tab must
 * produce complete plans with ZERO model calls and ZERO credit spend.
 *
 * The trap this guards is a silent no-op — if the flag were ignored, the app
 * would still work (plans come back either way) while quietly billing DeepSeek
 * and burning a user's daily credits. So the assertions are about what must NOT
 * happen (no invoke, no quota RPC), and the flag-ON case is asserted too, or a
 * broken mock would make the whole file pass vacuously.
 */

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));

const invoke = vi.fn();
const rpc = vi.fn();
// `from("restaurants").select().ilike().maybeSingle()` — the venue-name lookup
// the deterministic combo path does before reading the menu.
const maybeSingle = vi.fn(async () => ({ data: { id: "venue-1" } }));
const from = vi.fn(() => ({
  select: () => ({ ilike: () => ({ maybeSingle }) }),
}));
vi.mock("../../lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "user-1" } } } }),
    },
    from: (...args: unknown[]) => from(...(args as [])),
    rpc: (...args: unknown[]) => rpc(...args),
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
  },
}));

// Only the two DB reads are stubbed — the combo builder, item classifier and
// skeleton→plan conversion are the code under test and stay real.
const selectItineraryVenues = vi.fn();
const getMenuItemsForRestaurants = vi.fn();
vi.mock("../../lib/restaurants", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/restaurants")>()),
  selectItineraryVenues: (...args: unknown[]) => selectItineraryVenues(...args),
  getMenuItemsForRestaurants: (...args: unknown[]) =>
    getMenuItemsForRestaurants(...args),
}));

const menuItems: PlanMenuItem[] = [
  { name: "Beef Stew", price: 9, type: "main" },
  { name: "Grilled Chicken", price: 11, type: "main" },
  { name: "Sadza", price: 3, type: "side" },
  { name: "Garden Salad", price: 4, type: "side" },
  { name: "Coke", price: 2, type: "drink" },
  { name: "Still Water", price: 1, type: "drink" },
];

function skeleton(): ItineraryPlanSkeleton {
  return {
    variant: "balanced",
    title: "The Balanced Night",
    tagline: "A bit of everything, kept on budget.",
    stops: [
      {
        role: "dinner",
        roleLabel: "DINNER",
        stopBudget: 40,
        restaurant: { name: "Test Venue", location: "Borrowdale" },
        isActivity: false,
        menuItems,
        fallbackMealOptions: [
          {
            combo_name: "SET A",
            items: [{ dish: "Beef Stew", price: 9, qty: 2, is_extra: false }],
            combo_total: 18,
          },
        ],
        reused: false,
      },
    ],
  } as unknown as ItineraryPlanSkeleton;
}

/** Re-import the planner with the flag in the requested state (the const is
 *  read once at module load, so the module cache has to be dropped). */
async function loadPlanner(enabled: boolean | "unset") {
  vi.resetModules();
  vi.stubEnv("EXPO_PUBLIC_AI_PLANNER", enabled === "unset" ? undefined : enabled ? "1" : "0");
  return import("../../lib/ai-planner");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("EXPO_PUBLIC_AI_PLANNER=0 (pure algorithm)", () => {
  it("returns complete plans without calling the model or spending credits", async () => {
    selectItineraryVenues.mockResolvedValue([skeleton()]);
    const { generateAIPlansWithSkeletons } = await loadPlanner(false);

    const { plans } = await generateAIPlansWithSkeletons(
      40, "cozy", "Harare", "car", 2, 1,
    );

    expect(invoke).not.toHaveBeenCalled(); // no curate-vibe call
    expect(rpc).not.toHaveBeenCalled(); // no quota check, no usage increment
    expect(plans).toHaveLength(1);

    const stop = plans[0].itinerary[0];
    expect(stop.location).toContain("Test Venue");
    // A plan with no meal options is the failure this flag could plausibly
    // cause — the AI pass is what normally fills them in.
    expect(stop.meal_options.length).toBeGreaterThan(0);
    expect(stop.meal_options[0].items.length).toBeGreaterThan(0);
  });

  it("does not fire the draft callback (nothing follows it to polish)", async () => {
    selectItineraryVenues.mockResolvedValue([skeleton()]);
    const { generateAIPlansWithSkeletons } = await loadPlanner(false);
    const onDraft = vi.fn();

    await generateAIPlansWithSkeletons(
      40, "cozy", "Harare", "car", 2, 1, undefined, undefined, undefined,
      undefined, onDraft,
    );

    expect(onDraft).not.toHaveBeenCalled();
  });

  it("reshuffles locally instead of throwing 'couldn't shuffle'", async () => {
    const { reshufflePlanMeals } = await loadPlanner(false);
    const previousPlan = { itinerary: [] } as never;

    const plan = await reshufflePlanMeals(skeleton(), {
      people: 2, budget: 40, vibe: "cozy", cuisine: "", activity: "",
      location: "Harare", transport: "car", previousPlan,
      context: { mealType: "dinner" },
    });

    expect(invoke).not.toHaveBeenCalled();
    expect(plan.itinerary[0].meal_options.length).toBeGreaterThan(0);
  });
});

describe("EXPO_PUBLIC_AI_PLANNER=0 · venue combos (home / map / venue page)", () => {
  it("builds combos from the menu with no model call", async () => {
    getMenuItemsForRestaurants.mockResolvedValue(new Map([["venue-1", menuItems]]));
    const { generateRestaurantCombos } = await loadPlanner(false);

    const combos = await generateRestaurantCombos("Test Venue", 40, 2);

    expect(invoke).not.toHaveBeenCalled();
    expect(combos.length).toBeGreaterThan(0);
    for (const combo of combos) {
      // Every set must be a real order, not a bare drink or an empty shell —
      // this is the whole reason the deterministic builder is trusted here.
      expect(combo.items.length).toBeGreaterThan(0);
      expect(combo.items.some((i) => !/coke|water/i.test(i.dish))).toBe(true);
      expect(combo.combo_total).toBeGreaterThan(0);
    }
  });

  it("honours preselected dishes as a bias", async () => {
    getMenuItemsForRestaurants.mockResolvedValue(new Map([["venue-1", menuItems]]));
    const { generateRestaurantCombos } = await loadPlanner(false);
    const leads = (c: Awaited<ReturnType<typeof generateRestaurantCombos>>) =>
      c[0].items.map((i) => i.dish);

    // Party of ONE deliberately: with 2+ the party-variety rule pulls a second
    // main into the set on its own, so the preselected dish would show up
    // whether or not the bias worked — the assertion would prove nothing.
    // Baseline: the first set opens on Beef Stew (tier 0 wants the "red" family).
    expect(leads(await generateRestaurantCombos("Test Venue", 40, 1)))
      .not.toContain("Grilled Chicken");

    // Same menu, same budget, chicken tapped — now it must lead.
    expect(leads(await generateRestaurantCombos("Test Venue", 40, 1, ["Grilled Chicken"])))
      .toContain("Grilled Chicken");
  });

  it("reports a missing menu instead of returning an empty set", async () => {
    getMenuItemsForRestaurants.mockResolvedValue(new Map());
    const { generateRestaurantCombos } = await loadPlanner(false);

    await expect(generateRestaurantCombos("Test Venue", 40, 2)).rejects.toThrow(
      /No menu data/,
    );
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("EXPO_PUBLIC_AI_PLANNER unset (default)", () => {
  it("plans deterministically — an unset var must not re-enable the model", async () => {
    selectItineraryVenues.mockResolvedValue([skeleton()]);
    const { generateAIPlansWithSkeletons } = await loadPlanner("unset");

    const { plans } = await generateAIPlansWithSkeletons(40, "cozy", "Harare", "car", 2, 1);

    expect(invoke).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(plans[0].itinerary[0].meal_options.length).toBeGreaterThan(0);
  });

  it("builds venue combos deterministically too (home / map / venue page)", async () => {
    getMenuItemsForRestaurants.mockResolvedValue(new Map([["venue-1", menuItems]]));
    const { generateRestaurantCombos } = await loadPlanner("unset");

    expect((await generateRestaurantCombos("Test Venue", 40, 2)).length).toBeGreaterThan(0);
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("EXPO_PUBLIC_AI_PLANNER=1 (opt-in AI)", () => {
  it("still calls the model and meters credits", async () => {
    selectItineraryVenues.mockResolvedValue([skeleton()]);
    rpc.mockResolvedValue({ data: { allowed: true, source: "free_quota" } });
    invoke.mockResolvedValue({ data: { data: { options: [] } }, error: null });
    const { generateAIPlansWithSkeletons } = await loadPlanner(true);

    await generateAIPlansWithSkeletons(40, "cozy", "Harare", "car", 2, 1);

    expect(invoke).toHaveBeenCalledWith(
      "curate-vibe",
      expect.objectContaining({
        body: expect.objectContaining({ action: "composeItineraries" }),
      }),
    );
    expect(rpc).toHaveBeenCalledWith(
      "check_ai_plan_quota",
      expect.objectContaining({ p_user_id: "user-1" }),
    );
  });
});
