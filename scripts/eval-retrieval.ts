/**
 * Retrieval eval for the RAG venue search (companion to _concierge-eval.mjs).
 *
 * Runs grounded query → expected-venue cases against the LIVE embed-query
 * function + match_venues RPC and reports hit@5, plus assertions that the
 * hard maxPrice / location SQL filters actually constrain results.
 *
 * Run:  npx tsx scripts/eval-retrieval.ts
 * Exit: non-zero when hit@5 falls below the floor or a filter check fails —
 *       usable as a regression gate after changing embeddings, thresholds,
 *       or the document builder.
 */

import { config } from "dotenv";

config();

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
if (!URL || !ANON) {
  console.error("❌  Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env");
  process.exit(1);
}

const headers = {
  "Content-Type": "application/json",
  apikey: ANON,
  Authorization: `Bearer ${ANON}`,
};

const HIT_AT = 5;
const HIT_RATE_FLOOR = 0.6;

interface MatchRow {
  restaurant_id: string;
  restaurant_name: string;
  location: string | null;
  cost_per_person: number | null;
  similarity: number;
}

async function embed(text: string): Promise<number[]> {
  const res = await fetch(`${URL}/functions/v1/embed-query`, {
    method: "POST",
    headers,
    body: JSON.stringify({ text }),
  });
  const json = await res.json();
  if (!res.ok || !Array.isArray(json.embedding)) {
    throw new Error(`embed-query failed (${res.status}): ${JSON.stringify(json)}`);
  }
  return json.embedding;
}

async function match(
  embedding: number[],
  opts: { limit?: number; maxPrice?: number; location?: string } = {},
): Promise<MatchRow[]> {
  const res = await fetch(`${URL}/rest/v1/rpc/match_venues`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      query_embedding: `[${embedding.join(",")}]`,
      match_count: opts.limit ?? 10,
      match_threshold: 0.2,
      ...(opts.maxPrice != null ? { max_price: opts.maxPrice } : {}),
      ...(opts.location ? { filter_location: opts.location } : {}),
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`match_venues failed (${res.status}): ${JSON.stringify(json)}`);
  return json as MatchRow[];
}

// ─── Grounded cases (expected names verified against the live DB) ────────────

const CASES: { query: string; expectAny: string[] }[] = [
  { query: "authentic Thai dinner", expectAny: ["Chang Thai", "Sabai Thai"] },
  { query: "Chinese restaurant", expectAny: ["Great Wall", "CHINA GARDEN", "Kow Lee"] },
  { query: "Indian curry night", expectAny: ["Taj", "Spice Lounge"] },
  { query: "Greek food at Sam Levy's Village", expectAny: ["The Village Greek"] },
  { query: "seafood platter", expectAny: ["Ocean Basket"] },
  { query: "romantic French cafe brunch", expectAny: ["Café de Paris"] },
  { query: "trampoline park fun for kids", expectAny: ["Jump Trampoline Park"] },
  { query: "watch a movie at the cinema", expectAny: ["Westgate Cinemas", "Road House Cinema"] },
  { query: "traditional Zimbabwean food sadza", expectAny: ["Gavas", "Kapoto", "Afropolitan"] },
  { query: "peri peri flame grilled chicken", expectAny: ["Nando", "Chicken Hut", "Chicken Basket"] },
  { query: "smash burgers", expectAny: ["RocoMamas", "Steers"] },
  { query: "pottery and creative crafts", expectAny: ["Delicate Dugga Pottery"] },
  {
    query: "cozy coffee shop with cakes",
    expectAny: ["Vanilla Moon", "Pistachio", "The Bottom Drawer", "Cafe Nush", "Classic Desserts", "Vali's Bakery"],
  },
  { query: "family steakhouse in Borrowdale", expectAny: ["Spur"] },
  { query: "pizza place", expectAny: ["Pizza Inn", "St Elmo"] },
];

async function main() {
  console.log(`🔎  Retrieval eval — hit@${HIT_AT} over ${CASES.length} grounded cases\n`);

  let hits = 0;
  for (const c of CASES) {
    const rows = await match(await embed(c.query), { limit: HIT_AT });
    const names = rows.map((r) => r.restaurant_name);
    const hit = names.some((n) =>
      c.expectAny.some((e) => n.toLowerCase().includes(e.toLowerCase())),
    );
    if (hit) hits++;
    console.log(
      `  ${hit ? "✅" : "❌"}  "${c.query}"\n      top-${HIT_AT}: ${names.join(" | ") || "(none)"}`,
    );
  }

  const rate = hits / CASES.length;
  console.log(`\n📊  hit@${HIT_AT}: ${hits}/${CASES.length} (${Math.round(rate * 100)}%)`);

  // ── Hard-filter checks ──────────────────────────────────────────────────────
  let filtersOk = true;

  const priceRows = await match(await embed("dinner spots"), { limit: 20, maxPrice: 8 });
  const priceViolations = priceRows.filter(
    (r) => r.cost_per_person != null && r.cost_per_person > 8,
  );
  if (priceViolations.length > 0) {
    filtersOk = false;
    console.log(`  ❌  maxPrice=8 leaked: ${priceViolations.map((r) => `${r.restaurant_name} $${r.cost_per_person}`).join(", ")}`);
  } else {
    console.log(`  ✅  maxPrice=8 → ${priceRows.length} rows, all ≤ $8 (or unknown)`);
  }

  const locRows = await match(await embed("dinner"), { limit: 20, location: "Avondale" });
  const locViolations = locRows.filter(
    (r) => !(r.location ?? "").toLowerCase().includes("avondale"),
  );
  if (locViolations.length > 0) {
    filtersOk = false;
    console.log(`  ❌  location=Avondale leaked: ${locViolations.map((r) => r.restaurant_name).join(", ")}`);
  } else {
    console.log(`  ✅  location=Avondale → ${locRows.length} rows, all in Avondale`);
  }

  if (rate < HIT_RATE_FLOOR || !filtersOk) {
    console.error(`\n❌  Eval failed (floor ${Math.round(HIT_RATE_FLOOR * 100)}%${filtersOk ? "" : ", filter leak"}).`);
    process.exit(1);
  }
  console.log("\n✅  Eval passed.");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
