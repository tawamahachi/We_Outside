/**
 * One-time enrichment from a DineXp Harare scrape (25 restaurants): merges
 * description / cuisines / activities / vibes / country into restaurants that
 * already exist (matched by id after manual cross-referencing against the
 * live DB — most of these 25 were already seeded from a prior scrape), and
 * inserts the few that don't exist yet. New tag keys used here (spanish,
 * french, fusion, grills, cafe, bakery, desserts, cocktails, brunch) were
 * added to lib/venue-tags.ts / lib/vibes.ts alongside this script.
 *
 * Address is intentionally NOT set anywhere (per request) — new location
 * rows carry contact/rating only, so they won't appear on the map view until
 * an address/lat/lng is added later.
 *
 * Run (Node 20+):
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/import-dinexp-restaurants.ts
 */

import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config();

const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error(
    "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Set them in the environment (.env) and re-run.",
  );
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

function union(existing: string[] | null | undefined, add: string[]): string[] {
  return Array.from(new Set([...(existing ?? []), ...add]));
}

type Update = {
  id: string;
  name: string; // for logging only
  description: string;
  addCuisines: string[];
  addActivities?: string[];
  addVibes: string[];
  country: string;
};

// Matched by id against the live DB. Most locations already carry the right
// phone/rating (this DB was seeded from a near-identical prior scrape), so
// only restaurant-level fields are touched here unless noted otherwise.
const UPDATES: Update[] = [
  {
    id: "0c983072-7e17-4373-b434-39676389608c",
    name: "Harry's Coffee Shop",
    description:
      "A vibrant café nestled at Gate 3 of the Borrowdale Race Course, serving fresh Mediterranean and Mexican-inspired bowls in a picturesque setting — perfect for a leisurely meal or a quick, delicious bite.",
    addCuisines: ["greek", "mexican", "cafe"],
    addVibes: ["family", "casual"],
    country: "Greece",
  },
  {
    id: "86b01495-3d6f-452f-8139-558f2eb36a7e",
    name: "Organikks",
    description:
      "An Afro-chic restaurant group spanning two Borrowdale venues: Ndizvo, a fine-dining flagship serving African, seafood, steakhouse and Japanese fusion with romantic outdoor cabanas, and Patio, a relaxed open-air spot for Indian, seafood and buffet-style dining.",
    addCuisines: ["fusion", "grills"],
    addVibes: ["fine dining", "family", "outdoor", "cocktails", "artsy", "casual"],
    country: "Zimbabwe",
  },
  {
    id: "521f0482-9d5b-4dd4-a0f1-872d54b0f74d",
    name: "La Parada",
    description:
      "Authentic Spanish tapas and innovative cocktails in a stylish social hub, with breathtaking Rolf Valley mountain views — perfect for afternoon sundowners or an unforgettable evening out.",
    addCuisines: ["spanish"],
    addVibes: ["casual", "late night", "artsy", "group hangout", "cocktails"],
    country: "Spain",
  },
  {
    id: "76e62ede-69b6-4556-9033-11efd6e0f1ad",
    name: "Pistachio Café",
    description:
      "A Halal café in Sam Levy's Village serving international favourites and traditional Zimbabwean dishes. Renowned for breakfast and brunch in a cosy, family-friendly atmosphere.",
    addCuisines: ["cafe", "bakery"],
    addVibes: ["family", "outdoor", "brunch", "casual"],
    country: "Zimbabwe",
  },
  {
    id: "22a3cf5b-0a98-4eda-a304-72d9ff5cb0d4",
    name: "Chai Cafe",
    description:
      "A vibrant culinary gem on Churchill Ave offering a fusion of local and international flavours — energising breakfasts, wholesome lunches, decadent desserts and refreshing mocktails in a friendly, celebratory atmosphere.",
    addCuisines: ["desserts", "cafe"],
    addVibes: ["family", "casual", "group hangout", "brunch", "cocktails"],
    country: "Zimbabwe",
  },
  {
    id: "5c9d0ee6-8efc-47f3-a823-7b648b14337d",
    name: "Cafe Nush",
    description:
      "A trendy café group across Harare offering a premium dining experience with a diverse international menu and a unique Persian twist — fresh pastries, authentic pizza, locally-made gelato and house-blend coffee.",
    addCuisines: ["bakery", "cafe"],
    addVibes: ["casual", "group hangout", "trendy", "brunch"],
    country: "Zimbabwe",
  },
  {
    id: "4036af47-5c59-4eab-98a4-3a6a90a99945",
    name: "CHINA GARDEN ZW",
    description:
      "A premier casual dining restaurant offering an authentic Sichuan and Chinese cuisine experience, with elegant decor, private dining rooms, outdoor seating and extensive vegetarian options.",
    addCuisines: [],
    addVibes: ["family", "casual", "group hangout"],
    country: "China",
  },
  {
    id: "cdd2540b-4754-462d-ad04-399805c901d5",
    name: "The Upstate",
    description:
      "A stylish Afro-chic restaurant and bar on Enterprise Road serving modern African-fusion cuisine — charcoal-grilled meats, wood-fired pizzas and fresh salads, with big screens for live sport.",
    addCuisines: ["fusion", "grills"],
    addVibes: ["late night", "family", "group hangout", "cocktails"],
    country: "Zimbabwe",
  },
  {
    id: "5f5ccab0-255e-4b30-be66-6506a804402c",
    name: "The Fridge",
    description:
      "A cosy café and bakery in Highlands offering a warm, family-friendly atmosphere — fresh pastries, artisan breads and a welcoming brunch menu.",
    addCuisines: ["bakery", "cafe"],
    addVibes: ["family", "casual", "group hangout", "brunch"],
    country: "Zimbabwe",
  },
  {
    id: "3dea51c0-d816-48f4-84bc-e669de4ebb3d",
    name: "The Fig & Olive",
    description:
      "A scenic Mediterranean restaurant set within the Borrowdale Brook Golf Course — stunning views, outdoor seating, and a menu of Mediterranean favourites and grills.",
    addCuisines: ["grills"],
    addVibes: ["outdoor", "brunch"],
    country: "Greece",
  },
  {
    id: "f9505186-da15-4b76-b5b5-571cb12bd7ce",
    name: "Luna's Restaurant",
    description:
      "A tranquil Italian and Mediterranean escape in the gardens of Hunters Moon Estate, with cosy indoor and beautiful outdoor seating — family-friendly with an outdoor play area, plus vegan and vegetarian options.",
    addCuisines: [],
    addVibes: ["family", "outdoor"],
    country: "Italy",
  },
  {
    id: "c96d5b2d-c4d5-4772-ae76-5b8c192e8294",
    name: "Mbare Grills",
    description:
      "A bustling casual dining destination in Mbare specialising in authentic African and Zimbabwean grills — renowned for flavourful grilled chicken in a lively, social atmosphere.",
    addCuisines: ["zimbabwean", "grills"],
    addVibes: ["group hangout", "trendy"],
    country: "Zimbabwe",
  },
  {
    id: "096295b4-6459-4839-b037-365776fcaea8",
    name: "The Three Monkeys",
    description:
      "A culinary gem in a serene garden setting, serving a diverse international menu of pizzas and grills for breakfast, lunch and dinner — relaxed and rustic, with live music and beautiful outdoor seating.",
    addCuisines: ["italian", "grills"],
    addActivities: ["live music"],
    addVibes: ["family", "casual", "group hangout", "brunch"],
    country: "Italy",
  },
  {
    id: "e85ff888-5483-4c62-afa0-1cdd945cbe32",
    name: "The Kitchen",
    description:
      "Sophisticated all-day dining within the historic Hyatt Regency Harare (The Meikles), overlooking Africa Unity Square — a fusion of international cuisine and Zimbabwean flavours, with flame-grilled meats and creative à la carte dishes.",
    addCuisines: ["fusion", "grills"],
    addVibes: ["casual", "fine dining", "trendy", "cocktails"],
    country: "Zimbabwe",
  },
  {
    id: "784afd4a-22d1-44a0-8c7f-15686fa69600",
    name: "Café de Paris",
    description:
      "A charming French bistro and café on Churchill Avenue, blending Parisian elegance with warm African hospitality — renowned for traditional pastries and patisserie, all crafted from fresh, locally sourced ingredients.",
    addCuisines: ["french", "bakery", "cafe"],
    addVibes: ["romantic", "trendy", "brunch"],
    country: "France",
  },
  {
    id: "8baa998a-9771-4337-bdcd-c70c4303954e",
    name: "Cafe Veldemeer",
    description:
      "A charming café and patisserie in Arundel Village fusing European and local Zimbabwean cuisine — artisanal coffee, homemade pastries and decadent desserts, with vegetarian, vegan and gluten-free options.",
    addCuisines: ["bakery", "desserts", "cafe"],
    addVibes: ["casual", "artsy", "group hangout", "brunch"],
    country: "Zimbabwe",
  },
  {
    id: "168bcdfa-68d0-49f2-a0c8-2b6053d2f64b",
    name: "Mozambik Beverages and Spirits",
    description:
      "Vibrant Portuguese and Mozambican flavours at the Honeybear Greystone Park location — authentic seafood and grill dishes, refreshing cocktails and stunning sunset views in a family-friendly setting.",
    addCuisines: ["grills"],
    addVibes: ["family", "artsy", "cocktails"],
    country: "Portugal",
  },
  {
    id: "0c89b5d2-0813-4fa5-92cd-92ec0a299218",
    name: "Casa Mia Ristorante",
    description:
      "Authentic Italian cuisine on King George Road — wood-fired pizzas, fresh pasta and juicy ribs in a warm, family-friendly atmosphere with live music and lovely outdoor seating.",
    addCuisines: [],
    addActivities: ["live music"],
    addVibes: ["family", "casual", "group hangout"],
    country: "Italy",
  },
  {
    id: "8a2ba91d-0f3c-420f-9c24-d709204e6995",
    name: "Paula's Place",
    description:
      "Authentic Portuguese cuisine on Samora Machel Avenue — fresh seafood and traditional charcoal-grilled dishes in a warm, rustic atmosphere perfect for family gatherings.",
    addCuisines: ["grills"],
    addVibes: ["family", "casual", "group hangout"],
    country: "Portugal",
  },
  {
    id: "0442a9eb-60cd-4862-a1a3-31c7b4c11ac1",
    name: "The Smokehouse Harare",
    description:
      "A flame-grilled favourites destination at Greenfields Shopping Centre — authentic barbecue and artisan smoked meats with African-style sides, family-friendly by day and a buzzing late-night entertainment scene.",
    addCuisines: ["zimbabwean", "grills"],
    addActivities: ["live music"],
    addVibes: ["family", "late night", "cocktails"],
    country: "Zimbabwe",
  },
];

type Insert = {
  name: string;
  slug: string;
  description: string;
  cuisines: string[];
  activities: string[];
  vibes: string[];
  country: string;
  location: {
    title: string;
    phone: string | null;
    review_rating: number;
    review_count: number;
    category: string;
  };
};

// Genuinely new — no existing row matched after cross-referencing the full
// restaurants + locations tables.
const INSERTS: Insert[] = [
  {
    name: "Salt Zimbabwe",
    slug: "salt-zimbabwe",
    description:
      "A fusion of American classics and Mediterranean delights at the Lifestyle Centre in Borrowdale — a 100% halal-certified menu, signature Salt Double Burger, and live cooking in a relaxed, cozy atmosphere.",
    cuisines: ["fusion", "greek"],
    activities: [],
    vibes: ["casual", "family", "group hangout"],
    country: "Greece",
    location: {
      title: "Salt Zimbabwe",
      phone: "077 698 8822",
      review_rating: 4.4,
      review_count: 195,
      category: "Restaurant",
    },
  },
  {
    name: "Tiger's Milk Harare",
    slug: "tiger-s-milk-harare",
    description:
      "A high-energy bar and restaurant serving wood-fired pizzas, signature burgers and savoury grills paired with house-brewed craft lager — vibrant, trendy, with neon lighting and live entertainment.",
    cuisines: ["italian", "grills"],
    activities: ["live music"],
    vibes: ["casual", "late night", "trendy", "cocktails"],
    country: "Italy",
    location: {
      title: "Tiger's Milk Harare",
      phone: "077 395 3603",
      review_rating: 4.4,
      review_count: 12,
      category: "Bar & grill",
    },
  },
  {
    name: "The Skotch Kart Co.",
    slug: "the-skotch-kart-co",
    description:
      "A contemporary café in Highland Park fusing traditional Zimbabwean flavours with international techniques, using fresh local ingredients — casual and welcoming, with mobile food trailers for events.",
    cuisines: ["fusion", "cafe"],
    activities: [],
    vibes: ["casual", "family", "outdoor"],
    country: "Zimbabwe",
    location: {
      title: "The Skotch Kart Co.",
      phone: "078 005 7041",
      review_rating: 4.3,
      review_count: 34,
      category: "Cafe",
    },
  },
  {
    name: "Lush Restaurant",
    slug: "lush-restaurant",
    description:
      "A culinary gem inside The Country Club, Harare, blending traditional Zimbabwean and contemporary international cuisine in an elegant yet cozy atmosphere — beautiful outdoor seating and a strong cocktail selection.",
    cuisines: ["zimbabwean", "grills"],
    activities: [],
    vibes: ["casual", "outdoor", "group hangout", "cocktails"],
    country: "Zimbabwe",
    location: {
      title: "Lush Restaurant",
      phone: "071 604 3732",
      review_rating: 4.1,
      review_count: 458,
      category: "Restaurant",
    },
  },
];

// Special-case location fixes that don't fit the generic update/insert shape above.
const MBARE_GRILLS_PHONE = { restaurantId: "c96d5b2d-c4d5-4772-ae76-5b8c192e8294", phone: "078 499 3699" };
const THREE_MONKEYS_NEW_LOCATION = {
  restaurantId: "096295b4-6459-4839-b037-365776fcaea8",
  title: "The Three Monkeys Harare",
  phone: "071 693 8368",
  review_rating: 4.5,
  review_count: 701,
  category: "Restaurant",
};

async function main() {
  console.log(`Updating ${UPDATES.length} existing restaurants…`);
  for (const u of UPDATES) {
    const { data: current, error: fetchErr } = await db
      .from("restaurants")
      .select("cuisines, activities, vibes")
      .eq("id", u.id)
      .single();
    if (fetchErr || !current) {
      console.error(`  ✗ ${u.name}: fetch failed — ${fetchErr?.message ?? "not found"}`);
      continue;
    }
    const { error } = await db
      .from("restaurants")
      .update({
        description: u.description,
        cuisines: union(current.cuisines, u.addCuisines),
        activities: union(current.activities, u.addActivities ?? []),
        vibes: union(current.vibes, u.addVibes),
        country: u.country,
      })
      .eq("id", u.id);
    console.log(error ? `  ✗ ${u.name}: ${error.message}` : `  ✓ ${u.name}`);
  }

  console.log(`\nInserting ${INSERTS.length} new restaurants…`);
  for (const ins of INSERTS) {
    const { data: existing } = await db.from("restaurants").select("id").eq("name", ins.name).maybeSingle();
    if (existing) {
      console.log(`  · ${ins.name} already exists (id ${existing.id}), skipping insert`);
      continue;
    }
    const { data: created, error } = await db
      .from("restaurants")
      .insert({
        name: ins.name,
        slug: ins.slug,
        description: ins.description,
        cuisines: ins.cuisines,
        activities: ins.activities,
        vibes: ins.vibes,
        country: ins.country,
      })
      .select("id")
      .single();
    if (error || !created) {
      console.error(`  ✗ ${ins.name}: ${error?.message}`);
      continue;
    }
    // No address/lat/lng by request — this location won't show on the map view until one is added.
    const { error: locErr } = await db.from("locations").insert({
      restaurant_id: created.id,
      title: ins.location.title,
      phone: ins.location.phone,
      review_rating: ins.location.review_rating,
      review_count: ins.location.review_count,
      category: ins.location.category,
      status: "Open",
    });
    console.log(locErr ? `  ✗ ${ins.name} location: ${locErr.message}` : `  ✓ ${ins.name} + location`);
  }

  console.log("\nSpecial-case location fixes…");
  {
    const { error } = await db
      .from("locations")
      .update({ phone: MBARE_GRILLS_PHONE.phone })
      .eq("restaurant_id", MBARE_GRILLS_PHONE.restaurantId);
    console.log(error ? `  ✗ Mbare Grills phone: ${error.message}` : "  ✓ Mbare Grills phone set");
  }
  {
    const { data: existingLoc } = await db
      .from("locations")
      .select("id")
      .eq("restaurant_id", THREE_MONKEYS_NEW_LOCATION.restaurantId)
      .maybeSingle();
    if (existingLoc) {
      console.log("  · The Three Monkeys already has a location row, skipping insert");
    } else {
      const { error } = await db.from("locations").insert({
        restaurant_id: THREE_MONKEYS_NEW_LOCATION.restaurantId,
        title: THREE_MONKEYS_NEW_LOCATION.title,
        phone: THREE_MONKEYS_NEW_LOCATION.phone,
        review_rating: THREE_MONKEYS_NEW_LOCATION.review_rating,
        review_count: THREE_MONKEYS_NEW_LOCATION.review_count,
        category: THREE_MONKEYS_NEW_LOCATION.category,
        status: "Open",
      });
      console.log(error ? `  ✗ The Three Monkeys location: ${error.message}` : "  ✓ The Three Monkeys location added");
    }
  }

  console.log("\nDone.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
