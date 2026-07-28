import { describe, expect, it, vi } from "vitest";

// Same module stubs as combos.test.ts — lib/restaurants.ts loads the Supabase
// client at import time; pickActivityTicket itself is pure.
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock("../../lib/supabase", () => ({ supabase: {} }));

import { pickActivityTicket, type ActivityTicketItem } from "../../lib/restaurants";

const item = (category: string | null, name: string, price: number | null): ActivityTicketItem => ({
  category,
  name,
  price,
});

/** Rows below mirror real production data for each venue. */

// Roller's: 131 items, 130 of them food. The activity prices live in one
// "PRICE LIST" category that also holds bowling, VR and PS gaming.
const ROLLERS = [
  item("PRICE LIST", "BOWLING (GAME)", 10),
  item("PRICE LIST", "BOWLING (2 GAMES)", 15),
  item("PRICE LIST", "PS GAMING (50 MINS)", 10),
  item("PRICE LIST", "VIRTUAL REALITY (30MINS)", 10),
  item("PRICE LIST", "CAFÉ", 10),
  item("PRICE LIST", "ROLLER SKATING (45MINS)", 10),
  item("SIGNATURE BURGERS", "SKATERS DOUBLE BURGER", 8),
  item("COCKTAILS", "ROLLERS PINK PASSION", 8),
];

const WESTGATE = [
  item("Ticket Prices", "Platinum VIP", 12),
  item("Ticket Prices", "Adults", 7),
  item("Ticket Prices", "Kids", 5),
];

const JUMP = [
  item("Admission", "2 years and under", 5),
  item("Admission", "3 to 4 years old", 8),
  item("Admission", "5 years and over", 10),
];

const HAKA = [
  item("Entry Fees", "Adults", 10),
  item("Entry Fees", "Kids (4 - 12 yrs)", 5),
  item("Activities", "Canoeing", 20),
  item("Activities", "Horse Riding", 20),
];

// Road House Cinema files a $1 accessory inside MOVIE TICKETS alongside the
// real tiers — cheapest-wins would sell the plan a pair of 3D glasses.
const ROAD_HOUSE = [
  item("MOVIE TICKETS", "Adults 2D", 8),
  item("MOVIE TICKETS", "Adults 3D", 10),
  item("MOVIE TICKETS", "Kids 2D (10 & under)", 6),
  item("MOVIE TICKETS", "Seniors 2D (65+)", 6),
  item("MOVIE TICKETS", "3D Glasses", 1),
  item("MOVIE TICKETS", "Lux 2D All Admits", 12),
  item("POPCORN", "LARGE", 4),
];

// Casa Mia's "activity" is live music — a restaurant menu, no gate fee.
const CASA_MIA = [
  item("Starters", "Bruschetta", 6),
  item("Pizzas", "Margherita", 9),
  item("Drinks", "House Red", 5),
];

const price = (r: ReturnType<typeof pickActivityTicket>) =>
  "option" in r ? r.option.combo_total : r;

describe("pickActivityTicket", () => {
  it("picks the keyword-matched activity out of a shared price list", () => {
    const r = pickActivityTicket(ROLLERS, "roller skating", 1);
    expect("option" in r).toBe(true);
    if (!("option" in r)) return;
    expect(r.option.items).toHaveLength(1);
    expect(r.option.items[0].dish).toBe("ROLLER SKATING (45MINS)");
    expect(r.option.combo_total).toBe(10);
  });

  it("never mistakes a food item for a ticket", () => {
    const r = pickActivityTicket(ROLLERS, "roller skating", 1);
    if (!("option" in r)) throw new Error("expected a ticket");
    expect(r.option.items[0].dish).not.toMatch(/BURGER|PASSION/);
  });

  it("takes standard adult admission, not the kids or VIP tier", () => {
    expect(price(pickActivityTicket(WESTGATE, "movies", 1))).toBe(7);
  });

  it("skips age-banded concession rows", () => {
    expect(price(pickActivityTicket(JUMP, "trampoline", 1))).toBe(10);
  });

  it("prefers the entry fee over pricier add-on activities", () => {
    expect(price(pickActivityTicket(HAKA, "park", 1))).toBe(10);
  });

  it("prices the whole party", () => {
    const r = pickActivityTicket(WESTGATE, "movies", 2);
    if (!("option" in r)) throw new Error("expected a ticket");
    expect(r.option.items[0].qty).toBe(2);
    expect(r.option.items[0].price).toBe(7); // unit price stays per-ticket
    expect(r.option.combo_total).toBe(14);
  });

  it("never flags a ticket as over budget", () => {
    const r = pickActivityTicket(WESTGATE, "movies", 4);
    if (!("option" in r)) throw new Error("expected a ticket");
    expect(r.option.items[0].is_extra).toBe(false);
  });

  it("ignores add-ons filed under the ticket category", () => {
    const r = pickActivityTicket(ROAD_HOUSE, "movies", 1);
    if (!("option" in r)) throw new Error("expected a ticket");
    expect(r.option.items[0].dish).toBe("Adults 2D");
    expect(r.option.combo_total).toBe(8);
  });

  it("matches a plural activity chip to a singular venue category", () => {
    // "movies" must reach "MOVIE TICKETS" so popcorn never scopes in.
    const r = pickActivityTicket(ROAD_HOUSE, "movies", 1);
    if (!("option" in r)) throw new Error("expected a ticket");
    expect(r.option.items[0].dish).not.toBe("LARGE");
  });

  it("reports unpriced tickets instead of inventing a number", () => {
    const unpriced = ROAD_HOUSE.map((it) => ({ ...it, price: null }));
    expect(pickActivityTicket(unpriced, "movies", 2)).toEqual({ note: "Price at door" });
  });

  it("does not mistake coffee for an entry fee, or passion fruit for a pass", () => {
    const bar = [
      item("Hot Beverages", "Coffee", 3),
      item("COCKTAILS", "PASSION FRUIT FREZZO", 7),
    ];
    expect(pickActivityTicket(bar, "live music", 2)).toEqual({ note: "Free with your visit" });
  });

  it("reports free when the venue has no ticket category at all", () => {
    expect(pickActivityTicket(CASA_MIA, "live music", 2)).toEqual({
      note: "Free with your visit",
    });
  });

  it("falls back to the cheapest ticket when the keyword matches nothing", () => {
    // CycleHub: "cycling" doesn't literally appear in "Bicycle Hire".
    const cycleHub = [
      item("Forest Painting Sessions", "Small Canvas", 6),
      item("Bicycle Hire", "30 mins (Outside Farm)", 8),
      item("Bicycle Hire", "2 Hours (Within Farm)", 27),
    ];
    expect(price(pickActivityTicket(cycleHub, "cycling", 1))).toBe(6);
  });

  it("survives a venue with no menu rows", () => {
    expect(pickActivityTicket([], "live music", 2)).toEqual({ note: "Free with your visit" });
  });

  // Puttery Barn: a restaurant whose 212-row menu holds one $10 activity section.
  it("prices a restaurant-first games venue from its Activities section", () => {
    const putteryBarn = [
      item("Activities", "Putt-Putt", 10),
      item("Activities", "Board Games Unlimited", 10),
      item("Activities", "Kiddies Zone", 10),
      item("Main Dishes", "T-Bone Steak (350G)", 16),
      item("Cordials", "Passion Fruit", 1),
      item("Beers & Ciders", "Corkage & Bottle Prices", null),
    ];
    const r = pickActivityTicket(putteryBarn, "games", 2);
    expect("option" in r).toBe(true);
    if (!("option" in r)) return;
    expect(r.option.combo_total).toBe(20); // $10 × 2 people
    expect(r.option.items[0].dish).toBe("Board Games Unlimited"); // keyword-matched
  });

  // Eden Place files its rides under "Individual Activities" — the old anchored
  // /^activit/ only matched a category *starting* with "activit", so the whole
  // section was invisible and the stop fell through to "Free with your visit".
  it("finds tickets in a category that only contains the word 'Activities'", () => {
    const eden = [
      item("Entrance Fee", "Entrance", 5),
      item("Individual Activities", "Quad Adrenaline Curve Crusher", 15),
      item("Individual Activities", "Archery", 10),
      item("Individual Activities", "Archery for Kids", 5),
      item("Food Menu", "Burgers", 2),
    ];
    const r = pickActivityTicket(eden, "outdoor adventure", 2);
    expect("option" in r).toBe(true);
    if (!("option" in r)) return;
    expect(r.option.combo_total).toBe(10); // cheapest adult admission ($5) × 2
    expect(r.option.items[0].dish).toBe("Entrance");
  });

  // Eden Place really lists 16 rows under "Individual Activities", the cheapest a
  // $1 pool table. Quoting $1 for a night out there is worse than quoting nothing.
  it("quotes the door charge, not the cheapest à-la-carte extra", () => {
    const eden = [
      item("Entrance Fee", "Entrance", 5),
      item("Individual Activities", "Pool Table", 1),
      item("Individual Activities", "Darts", 5),
      item("Individual Activities", "Quad Adrenaline Curve Crusher", 15),
    ];
    expect(price(pickActivityTicket(eden, "outdoor adventure", 1))).toBe(5);
  });

  it("still resolves by keyword when nothing is an admission category", () => {
    // Roller's PRICE LIST holds skating, bowling and VR side by side — there is no
    // door charge, so the keyword must keep deciding.
    const r = pickActivityTicket(ROLLERS, "bowling", 1);
    expect("option" in r).toBe(true);
    if (!("option" in r)) return;
    expect(r.option.items[0].dish).toBe("BOWLING (GAME)");
  });
});
