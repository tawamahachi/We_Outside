import { beforeEach, describe, expect, it, vi } from "vitest";

// lib/ai-planner.ts pulls in the Supabase client and AsyncStorage at module
// load — neither resolves under the plain node test environment. The merge path
// under test never touches the network, so stub both to import it safely.
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock("../../lib/supabase", () => ({ supabase: {} }));

import { getComboStats, mergeAiIntoSkeletons } from "../../lib/ai-planner";
import type { ItineraryPlanSkeleton } from "../../lib/restaurants";
import type { MealOption } from "../../lib/plan-types";

/**
 * These counters decide whether the DeepSeek combo path stays in the product, so
 * they have to count the right thing: an AI combo that gets thrown out and
 * replaced by the deterministic builder is a MISS, even though the user still
 * sees a valid plan. Miscounting here reads as "the AI is doing great" while the
 * fallback quietly does all the work.
 */

const burger = { dish: "Beef Burger", price: 10, qty: 1 };
const fallbackCombo = (name: string): MealOption => ({
  combo_name: name,
  items: [{ dish: "Fallback Steak", price: 12, qty: 3, is_extra: false }],
  combo_total: 36,
});

// Only `name` and `location` are read off the restaurant by the merge path.
const venue = { name: "Test Venue", location: "Borrowdale" } as never;

function skeleton(role = "dinner"): ItineraryPlanSkeleton {
  return {
    variant: "balanced",
    title: "Deterministic Title",
    tagline: "Deterministic tagline",
    stops: [
      {
        role,
        roleLabel: "DINNER",
        stopBudget: 60,
        restaurant: venue,
        isActivity: false,
        menuItems: [],
        fallbackMealOptions: [fallbackCombo("SET A"), fallbackCombo("SET B")],
        reused: false,
      },
    ],
  } as ItineraryPlanSkeleton;
}

/** One AI plan option carrying the given combos for its single stop. */
const aiOption = (combos: Array<{ combo_name: string; items: unknown[] }>) => ({
  plan_title: "AI Title",
  tagline: "AI tagline",
  pro_tip: "AI pro tip",
  stops: [{ meal_options: combos }],
});

// Party of 3 at a dinner stop — per-person food coverage is enforced.
const merge = (ai: unknown[], people = 3) =>
  mergeAiIntoSkeletons([skeleton()], ai as never, people, "dinner");

describe("AI combo survival counters", () => {
  beforeEach(() => {
    // mergeAiIntoSkeletons doesn't reset (the generate/reshuffle entry points do),
    // so drive each case from a known zero by merging a failed call first.
    mergeAiIntoSkeletons([], [], 2, "dinner");
  });

  it("counts a complete, well-portioned combo as a survivor", () => {
    const before = getComboStats();
    merge([
      aiOption([
        { combo_name: "SET A", items: [{ ...burger, qty: 3 }, { dish: "Coke", price: 2, qty: 3 }] },
      ]),
    ]);
    const s = getComboStats();
    expect(s.seen - before.seen).toBe(1);
    expect(s.replaced - before.replaced).toBe(0);
  });

  it("counts a drink-only combo as replaced, not survived", () => {
    const before = getComboStats();
    merge([
      aiOption([
        { combo_name: "SET A", items: [{ dish: "Espresso", price: 3, qty: 3 }, { dish: "Still Water", price: 1, qty: 3 }] },
      ]),
    ]);
    const s = getComboStats();
    expect(s.seen - before.seen).toBe(1);
    expect(s.replaced - before.replaced).toBe(1);
  });

  it("counts an under-portioned combo as replaced (one burger, table of three)", () => {
    const before = getComboStats();
    merge([aiOption([{ combo_name: "SET A", items: [burger] }])]);
    const s = getComboStats();
    expect(s.seen - before.seen).toBe(1);
    expect(s.replaced - before.replaced).toBe(1);
  });

  it("counts a stop the model returned no combos for, which never reaches dedupe", () => {
    const before = getComboStats();
    merge([aiOption([])]);
    const s = getComboStats();
    expect(s.seen - before.seen).toBe(0);
    expect(s.stopsEmpty - before.stopsEmpty).toBe(1);
  });

  it("counts a failed compose call without inflating the survival denominator", () => {
    const before = getComboStats();
    merge([null]);
    const s = getComboStats();
    expect(s.callsFailed - before.callsFailed).toBe(1);
    expect(s.seen - before.seen).toBe(0);
  });

  it("returns a snapshot, not a live handle on the counters", () => {
    const snap = getComboStats();
    merge([aiOption([{ combo_name: "SET A", items: [burger] }])]);
    expect(getComboStats().seen).toBeGreaterThan(snap.seen);
  });
});
