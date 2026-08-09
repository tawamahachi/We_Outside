import { describe, expect, it } from "vitest";

// Same module-load stubs as combo-stats.test.ts — reshuffleSkeleton is pure, but
// lib/ai-planner.ts pulls the Supabase client and AsyncStorage in at import time.
import { vi } from "vitest";
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock("../../lib/supabase", () => ({ supabase: {} }));

import { reshuffleSkeleton } from "../../lib/ai-planner";
import type { ItineraryPlanSkeleton } from "../../lib/restaurants";

/**
 * The reshuffle button re-composes meals off the SAME skeleton. If that skeleton
 * comes back frozen — same menu order, same fallback sets — the model gets a
 * byte-identical prompt (which DeepSeek answers identically, blank included) and
 * every rejected combo swaps in the set already on screen. The button then does
 * visibly nothing, which is exactly the bug this guards.
 */

const menu = [
  { name: "T-Bone Steak", price: 18, type: "main" },
  { name: "Beef Burger", price: 10, type: "main" },
  { name: "Grilled Chicken", price: 12, type: "main" },
  { name: "Prawn Curry", price: 15, type: "main" },
  { name: "Sadza", price: 2, type: "side" },
  { name: "Chips", price: 3, type: "side" },
  { name: "Coke", price: 2, type: "drink" },
  { name: "Beer", price: 2, type: "drink" },
] as never[];

function skeleton(): ItineraryPlanSkeleton {
  return {
    variant: "balanced",
    title: "T",
    tagline: "t",
    stops: [
      {
        role: "dinner",
        roleLabel: "DINNER",
        stopBudget: 40,
        restaurant: { name: "Test Venue", location: "Borrowdale" },
        isActivity: false,
        menuItems: menu,
        fallbackMealOptions: [],
        reused: false,
      },
      {
        role: "activity",
        roleLabel: "🎟️ SKATING",
        stopBudget: 10,
        restaurant: { name: "Rink", location: "CBD" },
        isActivity: true,
        menuItems: [],
        fallbackMealOptions: [{ combo_name: "Ticket", items: [], combo_total: 10 }],
        reused: false,
      },
    ],
  } as unknown as ItineraryPlanSkeleton;
}

const names = (s: ItineraryPlanSkeleton) => s.stops[0].menuItems.map((i) => i.name).join("|");

describe("reshuffleSkeleton", () => {
  it("re-orders the menu the model sees", () => {
    const base = skeleton();
    // Shuffling 8 items into the identical order 12× running is ~impossible.
    const changed = Array.from({ length: 12 }, () =>
      names(reshuffleSkeleton(base, 2, "dinner")),
    ).some((n) => n !== names(base));
    expect(changed).toBe(true);
  });

  it("rebuilds the deterministic fallback sets", () => {
    const out = reshuffleSkeleton(skeleton(), 2, "dinner");
    expect(out.stops[0].fallbackMealOptions.length).toBeGreaterThan(0);
    for (const combo of out.stops[0].fallbackMealOptions) {
      expect(combo.items.length).toBeGreaterThan(0);
    }
  });

  it("leaves the input, the venues and activity stops untouched", () => {
    const base = skeleton();
    const before = names(base);
    const out = reshuffleSkeleton(base, 2, "dinner");
    expect(names(base)).toBe(before); // no mutation
    expect(out.stops.map((s) => s.restaurant.name)).toEqual(["Test Venue", "Rink"]);
    expect(out.stops[1]).toBe(base.stops[1]); // activity stop passed through
  });

  it("keeps the original sets when the menu is too thin to rebuild", () => {
    const base = skeleton();
    base.stops[0].menuItems = [{ name: "Coke", price: 2, type: "drink" }] as never[];
    base.stops[0].fallbackMealOptions = [
      { combo_name: "Set A", items: [{ dish: "Coke", price: 2, qty: 2 }], combo_total: 4 },
    ];
    const out = reshuffleSkeleton(base, 2, "dinner");
    expect(out.stops[0].fallbackMealOptions).toEqual(base.stops[0].fallbackMealOptions);
  });
});
