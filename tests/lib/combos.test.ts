import { describe, expect, it, vi } from "vitest";

// lib/restaurants.ts pulls in the Supabase client and AsyncStorage at module
// load — neither resolves under the plain node test environment. The combo
// builders under test are pure, so stub those modules to import them safely.
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock("../../lib/supabase", () => ({ supabase: {} }));

import { buildStopCombos, type PlanMenuItem } from "../../lib/restaurants";

type Sets = ReturnType<typeof buildStopCombos>;
const allDishes = (sets: Sets) => sets.flatMap((s) => s.items.map((i) => i.dish));
const mainDishes = (sets: Sets) => sets.map((s) => s.items[0]?.dish);

/**
 * Reproduces the café menu from the bug report. With the old builder (which only
 * tracked the main), the pricey "All Day Breakfast" was reused as the second dish
 * in every set: SET A/B/C all ended in "All Day Breakfast".
 */
const cafeMenu: PlanMenuItem[] = [
  { name: "All Day Breakfast", price: 10, type: "main" },
  { name: "Fairy Breakfast", price: 5, type: "main" },
  { name: "Breakfast Burrito", price: 5, type: "main" },
  { name: "Egg on Toast", price: 4, type: "main" },
  { name: "Pancakes", price: 6, type: "main" },
  { name: "Omelette", price: 5, type: "main" },
  { name: "French Toast", price: 6, type: "main" },
  { name: "Granola Bowl", price: 4, type: "main" },
];

describe("buildStopCombos · variety", () => {
  it("never repeats a dish across sets when the menu is large enough", () => {
    const sets = buildStopCombos(cafeMenu, 8, new Set());
    expect(sets).toHaveLength(3);
    const dishes = allDishes(sets);
    expect(new Set(dishes).size).toBe(dishes.length); // no dish appears twice
  });

  it("keeps every main distinct even on a tiny menu (small-menu fallback)", () => {
    const tinyMenu: PlanMenuItem[] = [
      { name: "Burger", price: 5, type: "main" },
      { name: "Pizza", price: 6, type: "main" },
      { name: "Wrap", price: 4, type: "main" },
      { name: "Fries", price: 2, type: "side" },
    ];
    const sets = buildStopCombos(tinyMenu, 10, new Set());
    expect(sets.length).toBeGreaterThanOrEqual(2);
    const mains = mainDishes(sets);
    expect(new Set(mains).size).toBe(mains.length); // mains never collide
  });

  it("avoids dishes already used at the same venue (cross-stop/variant tracking)", () => {
    const used = new Set<string>(["Fairy Breakfast", "All Day Breakfast"]);
    const sets = buildStopCombos(cafeMenu, 8, used);
    const dishes = allDishes(sets);
    expect(dishes).not.toContain("Fairy Breakfast");
    expect(dishes).not.toContain("All Day Breakfast");
  });
});
