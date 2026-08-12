import { describe, expect, it, vi } from "vitest";

// lib/restaurants.ts pulls in the Supabase client and AsyncStorage at module
// load — neither resolves under the plain node test environment. The combo
// builders under test are pure, so stub those modules to import them safely.
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock("../../lib/supabase", () => ({ supabase: {} }));

import {
  buildStopCombos,
  canMenuFeedParty,
  dishesMatchingTags,
  classifyItem,
  looksLikeDrinkName,
  toMealOption,
  venueNamesMatch,
  type PlanMenuItem,
} from "../../lib/restaurants";
import { comboTotal, foldDuplicateItems, portionCount } from "../../lib/plan-types";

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

/** Menu with a real value→treat spread for a party of two on a $20 stop. */
const partyMenu: PlanMenuItem[] = [
  { name: "Cheese Burger", price: 6, type: "main" },
  { name: "Hawaiian Pizza", price: 10, type: "main" },
  { name: "Half Chicken", price: 14, type: "main" },
  { name: "Soft Drink", price: 2, type: "drink" },
  { name: "Fruit Juice", price: 3, type: "drink" },
  { name: "House Beer", price: 4, type: "drink" },
  { name: "Side Salad", price: 2.5, type: "side" },
];

/** Café whose untyped drinks masquerade as mains (item_type defaults to "main"). */
const cafeTrap: PlanMenuItem[] = [
  { name: "Teas", price: 2, type: "main" }, // mistyped drink
  { name: "Sparkling Water", price: 4, type: "main" }, // mistyped drink
  { name: "Espresso", price: 3, type: "drink" },
  { name: "Bacon Plate", price: 10, type: "main" },
  { name: "Linguine with Pesto", price: 18, type: "main" },
];

describe("buildStopCombos · complete party meals", () => {
  it("feeds the whole party: a portion per person plus a drink each (qty-grouped)", () => {
    const sets = buildStopCombos(partyMenu, 20, new Set(), () => 0, 2);
    expect(sets).toHaveLength(3);
    for (const s of sets) {
      const drinks = s.items.filter((i) => looksLikeDrinkName(i.dish));
      const food = s.items.filter((i) => !looksLikeDrinkName(i.dish));
      expect(portionCount(drinks)).toBe(2); // one drink per person (Σ qty)
      expect(portionCount(food)).toBeGreaterThanOrEqual(2); // food portions for both
      // Never duplicate lines — one line per dish, portions carried by qty.
      const names = s.items.map((i) => i.dish.toLowerCase());
      expect(new Set(names).size).toBe(names.length);
    }
    // The value set fits the budget; the spread actually uses the money.
    expect(sets[0].combo_total).toBeLessThanOrEqual(20);
    expect(Math.max(...sets.map((s) => s.combo_total))).toBeGreaterThanOrEqual(14);
  });

  it("splits portions across two different mains when the menu affords it", () => {
    const sets = buildStopCombos(partyMenu, 30, new Set(), () => 0, 2);
    const mains = sets[0].items.filter(
      (i) => !looksLikeDrinkName(i.dish) && !/salad/i.test(i.dish),
    );
    expect(mains.length).toBeGreaterThanOrEqual(2); // two DIFFERENT mains…
    expect(new Set(mains.map((i) => i.dish)).size).toBe(mains.length);
    expect(portionCount(mains)).toBe(2); // …still exactly one portion per person
  });

  it("never emits a drink-only set, even when drinks are mistyped as mains", () => {
    const sets = buildStopCombos(cafeTrap, 20, new Set(), () => 0, 2);
    expect(sets.length).toBeGreaterThanOrEqual(1);
    for (const s of sets) {
      expect(s.items.some((i) => !looksLikeDrinkName(i.dish))).toBe(true);
    }
  });
});

describe("chip bias · dishesMatchingTags", () => {
  const mixedMenu: PlanMenuItem[] = [
    { name: "T-Bone Steak", price: 18, type: "main" },
    { name: "Beef Burger", price: 12, type: "main" },
    { name: "Spaghetti Bolognese", price: 11, type: "main" },
    { name: "Chocolate Brownie", price: 5, type: "dessert" },
    { name: "Coke", price: 2, type: "drink" },
  ];

  it("reads dish names through both taxonomies", () => {
    // cuisine regex ("spaghetti" → italian)…
    expect(dishesMatchingTags(mixedMenu, ["ITALIAN"])).toEqual(
      new Set(["spaghetti bolognese"]),
    );
    // …and the browse keywords, which know a brownie is a dessert.
    expect(dishesMatchingTags(mixedMenu, ["desserts"])).toEqual(
      new Set(["chocolate brownie"]),
    );
    expect(dishesMatchingTags(mixedMenu, []).size).toBe(0);
    expect(dishesMatchingTags(mixedMenu, ["nonsense"]).size).toBe(0);
  });

  it("leads the first set with the chipped dish instead of the tier's family", () => {
    // Tier 0 rotates onto "red" (steak/burger) unbiased — the chip must outrank it.
    const unbiased = buildStopCombos(mixedMenu, 40, new Set(), () => 0, 2);
    expect(unbiased[0].items[0].dish).toMatch(/Steak|Burger/);

    const biased = buildStopCombos(
      mixedMenu, 40, new Set(), () => 0, 2, false,
      dishesMatchingTags(mixedMenu, ["italian"]),
    );
    expect(biased[0].items[0].dish).toBe("Spaghetti Bolognese");
  });
});

describe("anchor guards & evening rounds", () => {
  it("never anchors a bare staple or veg side (the Rice + Mixed Veg 'meal')", () => {
    const menu: PlanMenuItem[] = [
      { name: "Rice", price: 3, type: "main" }, // staple mistyped as main
      { name: "Mixed Vegetables", price: 5, type: "main" }, // side mistyped as main
      { name: "Beef Stew", price: 8, type: "main" },
      { name: "Coke", price: 2, type: "drink" },
    ];
    const sets = buildStopCombos(menu, 30, new Set(), () => 0, 2);
    expect(sets.length).toBeGreaterThanOrEqual(1);
    for (const s of sets) {
      expect(s.items.some((i) => i.dish === "Beef Stew")).toBe(true); // the only real anchor
      expect(s.items[0].dish).not.toBe("Rice");
      expect(s.items[0].dish).not.toBe("Mixed Vegetables");
    }
  });

  it("keeps coffee/tea out of an evening round when cold drinks exist", () => {
    const menu: PlanMenuItem[] = [
      { name: "Beef Burger", price: 8, type: "main" },
      { name: "Chicken Wrap", price: 7, type: "main" },
      { name: "Coffee", price: 2, type: "drink" },
      { name: "Rooibos Tea", price: 2, type: "drink" },
      { name: "Coke", price: 3, type: "drink" },
      { name: "Castle Lager", price: 4, type: "drink" },
    ];
    const sets = buildStopCombos(menu, 40, new Set(), () => 0, 2, true);
    expect(sets.length).toBeGreaterThanOrEqual(1);
    for (const s of sets) {
      for (const it of s.items) {
        expect(/coffee|tea/i.test(it.dish)).toBe(false);
      }
    }
  });
});

describe("qty grouping (foldDuplicateItems / toMealOption)", () => {
  it("collapses duplicate lines into one qty line", () => {
    const folded = foldDuplicateItems([
      { dish: "Croissant", price: 10 },
      { dish: "Croissant", price: 10 },
      { dish: "Coffee", price: 3 },
    ]);
    expect(folded).toHaveLength(2);
    expect(folded[0]).toMatchObject({ dish: "Croissant", price: 10, qty: 2 });
    expect(folded[1].qty).toBeUndefined(); // qty 1 stays implicit
    expect(comboTotal(folded)).toBe(23);
    expect(portionCount(folded)).toBe(3);
  });

  it("toMealOption folds portions and flags over-budget lines qty-aware", () => {
    const combo: PlanMenuItem[] = [
      ...Array.from({ length: 5 }, () => ({ name: "Mighty Croissant", price: 10, type: "main" })),
      ...Array.from({ length: 5 }, () => ({ name: "Filter Coffee", price: 3, type: "drink" })),
    ];
    const option = toMealOption(combo, 40, "Set A");
    expect(option.items).toHaveLength(2); // two qty lines, never ten duplicates
    expect(option.items[0]).toMatchObject({ dish: "Mighty Croissant", qty: 5 });
    expect(option.combo_total).toBe(65);
    expect(option.items[0].is_extra).toBe(true); // $50 cumulative > $40 budget
    expect(option.items[1].is_extra).toBe(true);
  });
});

/**
 * Every case below is a set the app actually shipped. They all came from the old
 * builder picking dishes by price index with no idea what a dish IS.
 */
describe("regressions · sets that were not meals", () => {
  it("never anchors on a sectioned drink, however un-drinky the brand name", () => {
    // Cafe Veldemeer shipped "Zambezi + Babyccino + Castle Lager + water" as a
    // meal: item_type was "main" and neither brand hits the drink-name regex.
    const menu: PlanMenuItem[] = [
      { name: "Zambezi", price: 2, type: "main", category: "Beverages" },
      { name: "Babyccino", price: 2, type: "main", category: "Hot Drinks" },
      { name: "LS Still Water 500ml", price: 1, type: "main", category: "Beverages" },
      { name: "Castle Lager", price: 2, type: "main", category: "Beverages" },
      { name: "Ham & Cheese Toastie", price: 8, type: "main", category: "Light Meals" },
      { name: "Chicken Wrap", price: 8, type: "main", category: "Light Meals" },
      { name: "Side Salad", price: 3, type: "main", category: "Sides" },
    ];
    const sets = buildStopCombos(menu, 20, new Set(), () => 0, 2);
    expect(sets.length).toBeGreaterThanOrEqual(1);
    for (const s of sets) {
      expect(classifyItem({ name: s.items[0].dish, price: 0, type: "main" })).not.toBe("drink");
      const food = s.items.filter((i) => !looksLikeDrinkName(i.dish));
      expect(portionCount(food)).toBeGreaterThanOrEqual(2);
    }
  });

  it("never anchors on a dessert at a supper stop", () => {
    // Turkish Cafe's $4 "Set A" was Semolina Cake + Walnut Baklava + Chips.
    const menu: PlanMenuItem[] = [
      { name: "Semolina Cake", price: 1, type: "main", category: "Desserts" },
      { name: "Walnut Baklava", price: 1, type: "main", category: "Desserts" },
      { name: "Chips", price: 2, type: "main", category: "Sides" },
      { name: "Adana Kebab", price: 7, type: "main", category: "Grills" },
      { name: "Chicken Shish", price: 7, type: "main", category: "Grills" },
      { name: "Ayran", price: 2, type: "drink", category: "Beverages" },
    ];
    const sets = buildStopCombos(menu, 20, new Set(), () => 0, 2);
    expect(sets.length).toBeGreaterThanOrEqual(1);
    for (const s of sets) {
      expect(classifyItem({ name: s.items[0].dish, price: 0, type: "main" })).not.toBe("dessert");
    }
  });

  it("puts a starch under every grill and keeps the round intact for the last set", () => {
    // Turkish Cafe "Set C" was a bare T-Bone + Thighs: no starch, no drink,
    // because Set A had already consumed the only chips.
    const menu: PlanMenuItem[] = [
      { name: "T-Bone", price: 8, type: "main", category: "Grills" },
      { name: "Chicken Thighs", price: 8, type: "main", category: "Grills" },
      { name: "Lamb Chops", price: 9, type: "main", category: "Grills" },
      { name: "Chips", price: 2, type: "main", category: "Sides" },
      { name: "Coke", price: 2, type: "drink", category: "Beverages" },
    ];
    const sets = buildStopCombos(menu, 30, new Set(), () => 0, 2);
    expect(sets.length).toBeGreaterThanOrEqual(2);
    for (const s of sets) {
      const dishes = s.items.map((i) => i.dish);
      expect(dishes).toContain("Chips"); // the starch is shareable across sets
      expect(s.items.some((i) => looksLikeDrinkName(i.dish))).toBe(true);
    }
  });

  it("puts a staple under a relish, and never two staples in one set", () => {
    // Gavas shipped Mapfunde + Rice Dovi + Chips — three starches, no relish
    // pairing, chosen purely because they were the cheapest lines.
    const menu: PlanMenuItem[] = [
      { name: "Beef Stew", price: 6, type: "main", category: "Traditional" },
      { name: "Chicken Stew", price: 6, type: "main", category: "Traditional" },
      { name: "Sadza", price: 2, type: "main", category: "Sides" },
      { name: "Rice", price: 2, type: "main", category: "Sides" },
      { name: "Chips", price: 3, type: "main", category: "Sides" },
      { name: "Soft Drinks", price: 2, type: "drink", category: "Beverages" },
    ];
    const sets = buildStopCombos(menu, 30, new Set(), () => 0, 2);
    expect(sets.length).toBeGreaterThanOrEqual(1);
    for (const s of sets) {
      const roles = s.items.map((i) => classifyItem({ name: i.dish, price: 0, type: "main" }));
      expect(roles).toContain("relish");
      expect(roles).toContain("staple");
      expect(roles.filter((r) => r === "staple")).toHaveLength(1); // one starch, not three
    }
  });

  it("returns nothing rather than a drinks-only set when the menu has no meal", () => {
    // Gavas "Set C" was 2× Juices + 2× Wines and nothing else.
    const barOnly: PlanMenuItem[] = [
      { name: "Juices", price: 2, type: "main", category: "Beverages" },
      { name: "Wines", price: 15, type: "main", category: "Bar" },
      { name: "Water", price: 1, type: "main", category: "Beverages" },
    ];
    expect(buildStopCombos(barOnly, 40, new Set(), () => 0, 2)).toEqual([]);
  });

  it("leads each set on a different main", () => {
    const sets = buildStopCombos(partyMenu, 20, new Set(), () => 0, 2);
    const leads = sets.map((s) => s.items[0].dish);
    expect(new Set(leads).size).toBe(leads.length);
  });
});

describe("canMenuFeedParty (venue feedability gate)", () => {
  it("rejects a drinks-café whose real mains bust the per-person share", () => {
    // Only Bacon Plate ($10) fits a $10/head share — one anchor can't fill 3 sets.
    expect(canMenuFeedParty(cafeTrap, 20, 2)).toBe(false);
  });

  it("accepts a menu with several affordable anchors", () => {
    expect(canMenuFeedParty(partyMenu, 20, 2)).toBe(true);
  });
});

describe("venueNamesMatch (pinned-venue resolution)", () => {
  it("matches exact and case/spacing variants", () => {
    expect(venueNamesMatch("Style Bar", "Style Bar")).toBe(true);
    expect(venueNamesMatch("style  bar", "Style Bar")).toBe(true);
    expect(venueNamesMatch("The Style-Bar!", "The Style Bar")).toBe(true);
  });

  it("matches when the model appends a suburb (the drill-down bug)", () => {
    expect(venueNamesMatch("Style Bar Borrowdale", "Style Bar")).toBe(true);
    expect(venueNamesMatch("Hometown", "Hometown Shopping Centre")).toBe(true);
  });

  it("does not match different venues or trivially-short overlaps", () => {
    expect(venueNamesMatch("Style Bar", "Hometown")).toBe(false);
    expect(venueNamesMatch("Bar", "Style Bar")).toBe(false); // too short to be a real pin
    expect(venueNamesMatch("", "Style Bar")).toBe(false);
  });
});
