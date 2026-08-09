import { describe, expect, it } from "vitest";
import {
  classifyActivities,
  classifyActivitiesFromMenu,
  classifyCuisines,
  classifyMealTypes,
  cuisineToCountry,
  detectActivityIntent,
  groupVenues,
  servesFood,
} from "../../lib/venue-tags";

describe("venue-tags · detectActivityIntent", () => {
  it("reads the activity out of a compound outing request", () => {
    // The exact query that buried Puttery Barn at rank 31/194 in one blended search.
    const r = detectActivityIntent("dinner and some games in Harare saturday night 2 people $60 fun lively");
    expect(r.wantsActivity).toBe(true);
    expect(r.keys).toContain("games");
  });

  it("matches a bare 'games' that the menu classifier must never match", () => {
    // MENU_ACTIVITY_REGEXES deliberately ignores a bare "games" (it would swallow
    // every "Game Meat" section); the query side has to catch it.
    expect(detectActivityIntent("we want to play some games").keys).toContain("games");
    expect(classifyActivitiesFromMenu([{ category: "Game Meat", items: ["Kudu"] }])).toEqual([]);
  });

  it("flags a generic desire to do something, with no named activity", () => {
    const r = detectActivityIntent("we want something to do after dinner");
    expect(r.wantsActivity).toBe(true);
    expect(r.keys).toEqual([]);
  });

  it("reads Tari's stop_types field", () => {
    expect(detectActivityIntent("a mix of activities + food").wantsActivity).toBe(true);
  });

  it("stays quiet on a pure food conversation", () => {
    // False positives cost a date-night snapshot one of its restaurant slots, so
    // these must NOT trip: "garden"/"studio"/"art" are activity words in the
    // document classifier but ordinary scene-setting in a chat message.
    for (const msg of [
      "romantic dinner for two somewhere quiet with a garden",
      "cheap sushi near Avondale",
      "a lively bar with good cocktails and a dj",
      "breakfast spot with great coffee and pastries",
      "we want a steak, medium rare, nothing fancy",
    ]) {
      expect(detectActivityIntent(msg).wantsActivity, msg).toBe(false);
    }
  });

  it("returns nothing for empty text", () => {
    expect(detectActivityIntent("")).toEqual({ keys: [], wantsActivity: false });
  });
});

/** Rows mirror real production menus. */
describe("venue-tags · classifyActivitiesFromMenu", () => {
  // Puttery Barn: Google category "Restaurant", 212 menu rows, 204 of them food.
  // Everything that says "activity spot" lives in one 8-row section.
  const PUTTERY_BARN = [
    {
      category: "Activities",
      items: [
        "Putt-Putt",
        "Ping Pong",
        "Arcade Basketball",
        "Slug / Foosball",
        "Board Games Unlimited",
        "Pacman Machine",
        "VR Experience",
      ],
    },
    { category: "Beers and Ciders", items: ["The River Brewery Craft Beers (On Tap)", "Local Beers"] },
    { category: "Cordials", items: ["Passion Fruit", "Roses Lime"] },
    { category: "Main Dishes", items: ["Flaming Fillet Steak", "Chicken Schnitzel"] },
  ];

  // Eden Place: no Google category at all.
  const EDEN_PLACE = [
    { category: "Entrance Fee", items: ["Entrance"] },
    {
      category: "Individual Activities",
      items: ["Quad Bike Thriller Trail", "Zorbing Balls", "Archery", "Axe Throw"],
    },
    { category: "Group Games", items: ["Giant Jenga", "Trampoline", "Jumping Castle", "Volleyball"] },
    { category: "Food Menu", items: ["Burgers", "Hot dogs", "Plain Chips"] },
  ];

  it("tags a restaurant-first venue from its activity section", () => {
    expect(classifyActivitiesFromMenu(PUTTERY_BARN)).toEqual(["games"]);
  });

  it("tells indoor games apart from outdoor adventure by the item names", () => {
    const tags = classifyActivitiesFromMenu(EDEN_PLACE);
    expect(tags).toContain("outdoor adventure");
    expect(tags).toContain("games");
  });

  it("tags from the category name alone when it says what the activity is", () => {
    expect(
      classifyActivitiesFromMenu([{ category: "Pottery Painting", items: ["Piggy Bank", "Angel"] }]),
    ).toEqual(["painting"]);
  });

  it("never reads item names outside an activity section", () => {
    // The exact false positive this guard exists for: a drinks list is not a
    // games venue, and "Craft Beers" is not a pottery studio.
    expect(
      classifyActivitiesFromMenu([
        { category: "Cocktails", items: ["Pool Party Punch", "Passion Fruit Mojito"] },
        { category: "Beers & Ciders", items: ["Craft Beers", "Local Beers"] },
        { category: "Platters", items: ["Golfer Family Platter"] },
      ]),
    ).toEqual([]);
  });

  it("leaves a plain restaurant menu untagged", () => {
    expect(
      classifyActivitiesFromMenu([
        { category: "Starters", items: ["Bruschetta"] },
        { category: "Pizzas", items: ["Margherita"] },
        { category: "Game Meat", items: ["Kudu Steak", "Warthog Ribs"] },
      ]),
    ).toEqual([]);
  });

  it("reads a paintball venue as adventure, not as a pottery studio", () => {
    expect(
      classifyActivitiesFromMenu([{ category: "Activities", items: ["Paintball (20 balls)"] }]),
    ).toEqual(["outdoor adventure"]);
  });

  it("returns nothing for a venue with no menu", () => {
    expect(classifyActivitiesFromMenu([])).toEqual([]);
  });
});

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

describe("venue-tags · servesFood", () => {
  it("keeps a plain restaurant", () => {
    expect(servesFood({ name: "Amanzi", category: "Restaurant", activities: [], menuItemCount: 60 })).toBe(true);
  });

  it("rejects a cinema whose only menu is the snack counter", () => {
    // The bug this exists for: popcorn made Ster-Kinekor a valid dinner stop.
    expect(
      servesFood({ name: "Ster-Kinekor Sam Levy's", category: "Movie theater", activities: ["movies"], menuItemCount: 12 }),
    ).toBe(false);
  });

  it("keeps a venue that does both", () => {
    expect(
      servesFood({ name: "Puttery Barn", category: "Restaurant", activities: ["games"], menuItemCount: 40 }),
    ).toBe(true);
  });

  it("defaults an uncategorised venue to food rather than hiding it", () => {
    // Most scraped rows have a blank category; demoting them would lose real
    // restaurants, which is the worse error.
    expect(servesFood({ name: "Eden Place", category: null, activities: ["outdoor adventure"], menuItemCount: 30 })).toBe(true);
  });

  it("needs a menu at all", () => {
    expect(servesFood({ name: "Harare Gardens", category: "Park", activities: ["park"], menuItemCount: 0 })).toBe(false);
  });
});

describe("venue-tags · groupVenues", () => {
  const cinema = { name: "Ster-Kinekor", category: "Movie theater", activities: ["movies"], menuItemCount: 12 };
  const diner = { name: "Amanzi", category: "Restaurant", activities: [], menuItemCount: 60 };
  const both = { name: "Puttery Barn", category: "Restaurant", activities: ["games"], menuItemCount: 40 };
  const park = { name: "Harare Gardens", category: "Park", activities: ["park"], menuItemCount: 0 };

  it("separates the groups and puts food first", () => {
    const keys = groupVenues([cinema, diner, park]).map((s) => s.key);
    expect(keys).toEqual(["food", "movies", "park"]);
  });

  it("lists a food+activity venue in BOTH its sections", () => {
    const sections = groupVenues([diner, both]);
    const food = sections.find((s) => s.key === "food")!;
    const games = sections.find((s) => s.key === "games")!;
    expect(food.venues).toContain(both);
    expect(games.venues).toContain(both);
  });

  it("never files a pure activity venue under food", () => {
    const food = groupVenues([cinema, park]).find((s) => s.key === "food");
    expect(food).toBeUndefined();
  });
});
