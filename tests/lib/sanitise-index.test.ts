import { describe, expect, it, vi } from "vitest";

// Same module-load stubs as combo-stats.test.ts — ai-planner pulls in the
// Supabase client and AsyncStorage, neither of which resolves under node.
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock("../../lib/supabase", () => ({ supabase: {} }));

import { sanitisePlansPreservingIndex } from "../../lib/ai-planner";
import type { AIPlan } from "../../lib/plan-types";

/**
 * `plans[i]` and `skeletons[i]` must describe the same night. Two things break
 * if the sanitiser is allowed to drop a plan: `reshuffleMeals` reshuffles the
 * wrong itinerary (`skeletons[selectedIndex]`), and the streaming draft→polish
 * swap moves a night out from under a selection the user already made.
 */

function plan(title: string, dish: string): AIPlan {
  return {
    plan_title: title,
    tagline: "tagline",
    itinerary: [
      {
        time: "19:00",
        activity: "Dinner",
        location: "Test Venue",
        meal_options: [
          { combo_name: "Combo", items: [{ dish, price: 10 }], combo_total: 10 },
        ],
        estimated_cost_usd: 10,
      },
    ],
    total_estimated_spend: 10,
    pro_tip: "tip",
  };
}

// "Pottery workshop" hits the non-food denylist, so this plan's only combo is
// stripped, its only stop is dropped, and the whole plan would be discarded.
const doomed = (title: string) => plan(title, "Pottery Workshop");
const fine = (title: string) => plan(title, "Beef Burger");

describe("sanitisePlansPreservingIndex", () => {
  it("substitutes the fallback in place instead of shrinking the array", () => {
    const plans = [fine("A"), doomed("B"), fine("C")];
    const fallbacks = [fine("A-det"), fine("B-det"), fine("C-det")];

    const out = sanitisePlansPreservingIndex(plans, fallbacks);

    expect(out).toHaveLength(3);
    expect(out.map((p) => p.plan_title)).toEqual(["A", "B-det", "C"]);
  });

  it("keeps surviving plans at their original index", () => {
    const plans = [doomed("A"), doomed("B"), fine("C")];

    const out = sanitisePlansPreservingIndex(plans, [
      fine("A-det"),
      fine("B-det"),
      fine("C-det"),
    ]);

    // Without index preservation "C" would land at index 0.
    expect(out[2].plan_title).toBe("C");
  });

  it("never yields a hole, even when the fallback is itself unusable", () => {
    // A deterministic plan is normally valid, but nothing guarantees it survives
    // the denylist. Prefer it anyway — an undefined slot would crash the cards.
    const out = sanitisePlansPreservingIndex([doomed("A")], [doomed("A-det")]);

    expect(out).toHaveLength(1);
    expect(out[0]?.plan_title).toBe("A-det");
  });

  it("keeps the original plan when there is no fallback at that index", () => {
    const out = sanitisePlansPreservingIndex([doomed("A")], []);

    expect(out).toHaveLength(1);
    expect(out[0]?.plan_title).toBe("A");
  });

  it("still strips non-food items from plans that survive", () => {
    const mixed = plan("A", "Beef Burger");
    mixed.itinerary[0].meal_options[0].items.push({ dish: "Entry Fee", price: 5 });

    const out = sanitisePlansPreservingIndex([mixed], [fine("A-det")]);

    expect(out[0].itinerary[0].meal_options[0].items.map((i) => i.dish)).toEqual([
      "Beef Burger",
    ]);
  });
});
