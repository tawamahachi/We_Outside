import { describe, expect, it } from "vitest";
import {
  classifyActivities,
  classifyCuisines,
  classifyMealTypes,
  cuisineToCountry,
} from "../../lib/venue-tags";

describe("venue-tags · classifyCuisines", () => {
  it("detects the country-themed cuisines the planner matches on", () => {
    expect(classifyCuisines("Beijing Wok House", "Chinese restaurant")).toContain("chinese");
    expect(classifyCuisines("Maharaja", "Indian", "Butter Chicken, Naan, Biryani")).toContain("indian");
    expect(classifyCuisines("Bangkok Kitchen", "Thai restaurant")).toContain("thai");
  });

  it("detects cuisine from menu item names alone", () => {
    expect(classifyCuisines("Generic Spot", "Restaurant", "Margherita Pizza, Spaghetti Carbonara")).toContain("italian");
    expect(classifyCuisines("The Grill", "Restaurant", "Chicken Tikka Masala")).toContain("indian");
  });

  it("maps Portuguese / peri-peri venues", () => {
    expect(classifyCuisines("Nando's Avondale", "Chicken restaurant")).toContain("portuguese");
  });

  it("returns an empty array when nothing matches", () => {
    expect(classifyCuisines("Plain Diner", "Restaurant")).toEqual([]);
  });
});

describe("venue-tags · classifyActivities", () => {
  it("tags entertainment venues by name/category", () => {
    expect(classifyActivities("Ster-Kinekor", "Cinema")).toContain("movies");
    expect(classifyActivities("Megalanes Bowling", "Bowling alley")).toContain("bowling");
    expect(classifyActivities("Harare Gardens", "Park")).toContain("park");
    expect(classifyActivities("Sip & Paint Studio", "Art studio")).toContain("painting");
  });

  it("tags live-music venues from 'about' amenity text", () => {
    expect(classifyActivities("The Venue", "Bar", "Live music every Friday")).toContain("live music");
  });

  it("matches the lowercased chip vocabulary (incl. spaces)", () => {
    expect(classifyActivities("City Rink", "Roller skating rink")).toContain("roller skating");
  });
});

describe("venue-tags · classifyMealTypes", () => {
  it("never tags a coffee shop / bakery / tea room with dinner", () => {
    for (const [name, category] of [
      ["Aroma Caffè", "Coffee shop"],
      ["Maize & Mingle Cafe", "Café"],
      ["Sweet Crumb", "Bakery"],
      ["The Tea Room", "Tea room"],
    ] as const) {
      const meals = classifyMealTypes(name, category);
      expect(meals).not.toContain("dinner");
      expect(meals).toContain("breakfast");
    }
  });

  it("tags restaurants, grills and bars as dinner venues", () => {
    expect(classifyMealTypes("The Smokehouse", "Grill restaurant")).toContain("dinner");
    expect(classifyMealTypes("Spur Zimbabwe", "Steakhouse")).toContain("supper");
    const bar = classifyMealTypes("Harare Sports Bar", "Bar");
    expect(bar).toContain("dinner");
    expect(bar).toContain("drinks");
  });

  it("defaults unknown venues to lunch + dinner (safe generic)", () => {
    const meals = classifyMealTypes("Mystery Spot", "");
    expect(meals).toContain("lunch");
    expect(meals).toContain("dinner");
    expect(meals).not.toContain("breakfast");
  });

  it("picks up explicit breakfast signals in the name", () => {
    expect(classifyMealTypes("Sunrise Grill", "Restaurant")).toContain("breakfast");
  });

  it("a café-grill hybrid serves both morning and evening", () => {
    const meals = classifyMealTypes("Garden Café & Grill", "Restaurant");
    expect(meals).toContain("breakfast");
    expect(meals).toContain("dinner");
  });
});

describe("venue-tags · cuisineToCountry", () => {
  it("maps a cuisine to its country of origin", () => {
    expect(cuisineToCountry(["indian"])).toBe("India");
    expect(cuisineToCountry(["thai"])).toBe("Thailand");
    expect(cuisineToCountry(["chinese"])).toBe("China");
  });

  it("uses the first mapped cuisine when several are present", () => {
    expect(cuisineToCountry(["italian", "chinese"])).toBe("Italy");
  });

  it("defaults to Zimbabwe with no cuisine", () => {
    expect(cuisineToCountry([])).toBe("Zimbabwe");
  });
});
