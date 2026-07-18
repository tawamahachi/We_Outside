// Concierge evaluation harness — replicates the client flow against the LIVE
// edge function so we can observe real multi-turn behaviour. Run:
//   node scripts/_concierge-eval.mjs
import { readFileSync } from "node:fs";

// --- load .env (with .env.local overlay) -----------------------------------
const env = {};
for (const file of [".env", ".env.local"]) {
  let raw = "";
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const URL = env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!URL || !ANON) throw new Error("Missing Supabase creds in .env.local");

const headers = {
  "Content-Type": "application/json",
  apikey: ANON,
  Authorization: `Bearer ${ANON}`,
};

// --- transient-failure retry (this network drops connections regularly) ----
async function fetchWithRetry(url, init) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(url, init);
    } catch (e) {
      const transient = e instanceof TypeError || /fetch failed|ECONNRESET|UND_ERR/i.test(String(e?.cause ?? e));
      if (!transient || attempt >= 5) throw e;
      console.log(`\x1b[33m  … network flake (attempt ${attempt}), retrying in ${attempt * 10}s\x1b[0m`);
      await new Promise((r) => setTimeout(r, attempt * 10000));
    }
  }
}

// --- replicate buildVenueSnapshot -----------------------------------------
function cleanArea(raw) {
  if (!raw) return "Harare";
  let s = String(raw)
    .replace(/^[A-Z0-9]{4,}\+[A-Z0-9]{2,}\s*/i, "")
    .replace(/,\s*(Harare|Zimbabwe)\s*$/gi, "")
    .trim();
  return s || "Harare";
}

async function buildVenueSnapshot(limit = 30) {
  // The pre-joined views are authed-only since the scraping hardening — anon
  // reads go through the metered get_venue_feed RPC, same as the app.
  const res = await fetchWithRetry(`${URL}/rest/v1/rpc/get_venue_feed`, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_after: null, p_limit: 1000 }),
  });
  let data = await res.json();
  if (Array.isArray(data)) {
    data = [...data]
      .sort((a, b) => (b.review_count ?? 0) - (a.review_count ?? 0))
      .slice(0, limit);
  }
  if (!Array.isArray(data) || !data.length)
    return { context: "", names: new Set(), suburbs: new Set(), categories: new Map() };
  const names = new Set();
  const suburbs = new Set();
  const categories = new Map(); // lowercased venue name → category
  const context = data
    .map((v, i) => {
      if (v.name) {
        names.add(String(v.name));
        categories.set(String(v.name).toLowerCase(), String(v.category ?? ""));
      }
      const area = cleanArea(v.location);
      if (area && area !== "Harare") suburbs.add(area);
      const cuisines = Array.isArray(v.cuisines) && v.cuisines.length ? v.cuisines.slice(0, 3).join(", ") : "";
      const vibes = Array.isArray(v.vibes) && v.vibes.length ? v.vibes.slice(0, 3).join(", ") : "";
      const activities = Array.isArray(v.activities) && v.activities.length ? v.activities.slice(0, 3).join(", ") : "";
      const price = v.cost_per_person ? `~$${Math.round(Number(v.cost_per_person))}/person` : v.price_level || "";
      const parts = [
        `${i + 1}. ${v.name}`, v.category,
        cuisines && `cuisine: ${cuisines}`, vibes && `vibe: ${vibes}`,
        activities && `activities: ${activities}`, price, area && `area: ${area}`,
        v.menu_item_count ? `${v.menu_item_count} menu items` : "",
      ].filter(Boolean);
      return parts.join(" | ");
    })
    .join("\n");
  return { context, names, suburbs, categories };
}

// --- call the function -----------------------------------------------------
async function callConcierge(body) {
  const res = await fetchWithRetry(`${URL}/functions/v1/curate-vibe`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(json)}`);
  return { data: json.data, finish: json._finish };
}

// --- scripted conversations ------------------------------------------------
const SCENARIOS = [
  {
    name: "date night (regression)",
    script: [
      "i want a date night with my girlfriend, looking for a cool place with great aesthetics and good food somewhere romantic and not much noise, my budget for food for both of us is 30",
      "Open to any area",
      "No dietary restrictions, she loves seafood though",
      "Just dinner, no activity",
      "Show me another route",
    ],
  },
  {
    name: "drinks night (5 friends, $40 total)",
    script: [
      "saturday hangout drinks with my friends anywhere in harare and a total budget of $40 for the 5 of us",
      "chill vibe, just wanna catch up",
      "beers and ciders for the boys",
      "that's everything — hook us up",
    ],
    // Stop as soon as options land — the drinks checks don't need refinement turns.
    stopEarlyWhenReady: true,
    drinks: { statedTotal: 40, people: 5 },
  },
];

const ALCOHOL_ASK_RE = /alcohol|beers?|ciders?|cocktails?|mocktails?|sober|non[- ]?alcoholic/i;
const CAFE_CATEGORY_RE = /caf(e|é)|coffee|bakery|tea room|patisserie/i;

function buildHistory(messages) {
  return messages
    .filter((m) => !m.isAction)
    .map((m) => {
      let content = m.text;
      if (m.options?.length) {
        const shown = m.options
          .map((o) => {
            const venues = o.venues?.length ? o.venues : (o.stop_breakdown ?? []).map((s) => s.venue);
            return `${o.title} [${venues.join(", ")}] $${o.budget}`;
          })
          .join("; ");
        content += `\n(Options already shown: ${shown})`;
      }
      return { role: m.role, content };
    })
    .filter((t) => t.content.trim().length > 0)
    .slice(-12);
}

// Only flag a location as bad if it looks foreign / invented — i.e. it's not
// "Harare", not a recognised local area token, and not derivable from the data.
const LOCAL_AREA_HINTS = ["harare", "borrowdale", "avondale", "msasa", "highlands", "greendale", "hatfield", "belgravia", "mount pleasant", "mt pleasant", "newlands", "milton park", "eastlea", "cbd", "town", "pomona", "marlborough", "chisipite", "ballantyne"];
function locationLooksInvented(loc, suburbs) {
  if (!loc) return false;
  const l = loc.toLowerCase();
  if (LOCAL_AREA_HINTS.some((h) => l.includes(h))) return false;
  // derivable from a real venue area substring?
  for (const s of suburbs) {
    if (s.toLowerCase().includes(l) || l.includes(s.toLowerCase().split(",")[0].trim())) return false;
  }
  return true; // nothing local matched → likely invented
}

const C = { reset: "\x1b[0m", dim: "\x1b[2m", cyan: "\x1b[36m", green: "\x1b[32m", yellow: "\x1b[33m", red: "\x1b[31m", bold: "\x1b[1m" };

// Rubric counters (aggregated across scenarios).
const rubric = {
  hallucinatedVenues: 0,
  collapses: 0,
  contextLost: 0,
  repeatRouteFailed: 0,
  drinksAskMissed: 0,   // drinks-led occasion but Tari never asked about alcohol
  drinksNotCaptured: 0, // reached ready without understanding.drinks
  budgetUnitBad: 0,     // option.budget looks like a party total, not per-person
  cafeVenue: 0,         // café/bakery/coffee venue proposed for a drinks night
  neverReady: 0,        // scenario ended without any options
  turns: 0,
};

async function runScenario(scenario, snap) {
  console.log(`${C.bold}══ SCENARIO: ${scenario.name} ══${C.reset}\n`);
  const messages = [
    { role: "assistant", text: "Hey, I'm Tari…", understanding: undefined },
  ];
  let lastShownVenues = [];
  let sawDrinksQuestion = false;
  let reachedReady = false;
  let lastUnderstanding = null;

  for (let i = 0; i < scenario.script.length; i++) {
    const userText = scenario.script[i];
    messages.push({ role: "user", text: userText });
    const history = buildHistory(messages);
    const currentUnderstanding = [...messages].reverse().find((m) => m.role === "assistant" && m.understanding)?.understanding;
    const latestUserMessage = userText;

    console.log(`${C.bold}${C.cyan}── TURN ${i + 1} ──${C.reset}`);
    console.log(`${C.cyan}USER:${C.reset} ${userText}`);

    let data, finish;
    try {
      ({ data, finish } = await callConcierge({
        action: "conciergeChat",
        message: latestUserMessage,
        history,
        preferences: { budget: 50, people: 2, vibes: [] },
        locationHint: null,
        timeContext: "evening",
        venueContext: snap.context || null,
        currentUnderstanding: currentUnderstanding ?? null,
      }));
    } catch (e) {
      console.log(`${C.red}ERROR: ${e.message}${C.reset}\n`);
      break;
    }

    rubric.turns++;
    const phase = (data?.options?.length ?? 0) > 0 ? "ready" : "gathering";
    const isSafeFallback = data?.reply?.startsWith("Sorry — I drifted");
    console.log(`${C.green}TARI [${phase}]:${C.reset} ${data?.reply ?? "(no reply)"} ${C.dim}(finish=${finish})${C.reset}`);
    if (!data?.reply || isSafeFallback) {
      rubric.collapses++;
      if (!data?.reply) console.log(`${C.red}  RAW DATA: ${JSON.stringify(data).slice(0, 800)}${C.reset}`);
    }

    // understanding — context retention
    const u = data?.understanding ?? {};
    lastUnderstanding = u;
    const known = Object.entries(u).filter(([, v]) => v != null && String(v).trim()).map(([k, v]) => `${k}=${v}`);
    console.log(`${C.yellow}  understanding:${C.reset} ${known.join(", ") || "(empty)"}`);
    if (i > 0 && known.length === 0) rubric.contextLost++;

    if (data?.quick_replies?.length) console.log(`${C.dim}  quick_replies: ${data.quick_replies.join(" | ")}${C.reset}`);

    // Drinks-led scenario: Tari must ask about alcohol while gathering (reply
    // or quick_replies), before it ever proposes venues.
    if (scenario.drinks && phase === "gathering") {
      const askText = `${data?.reply ?? ""} ${(data?.quick_replies ?? []).join(" ")}`;
      if (ALCOHOL_ASK_RE.test(askText)) sawDrinksQuestion = true;
    }

    // options + venue validation
    let theseVenues = [];
    if (data?.options?.length) {
      reachedReady = true;
      for (const opt of data.options) {
        const venues = opt.venues ?? (opt.stop_breakdown ?? []).map((s) => s.venue);
        theseVenues.push(...venues);
        const bad = venues.filter((v) => v && !snap.names.has(v) && ![...snap.names].some((n) => n.toLowerCase() === String(v).toLowerCase()));
        rubric.hallucinatedVenues += bad.length;
        const locBad = locationLooksInvented(opt.location, snap.suburbs);
        if (locBad) rubric.hallucinatedVenues += 1;
        console.log(`  • ${C.bold}${opt.title}${C.reset} ($${opt.budget}, ${opt.location}${locBad ? ` ${C.red}⚠INVENTED-LOCATION${C.reset}` : ""})`);
        console.log(`    venues: ${venues.map((v) => (bad.includes(v) ? `${C.red}${v}⚠HALLUCINATED${C.reset}` : `${C.green}${v}${C.reset}`)).join(", ") || "(none)"}`);

        if (scenario.drinks) {
          // option.budget is per-person; a value near the stated party TOTAL
          // means the unit bug is back ($40 "per person" for a $40-total night).
          const perHead = scenario.drinks.statedTotal / scenario.drinks.people;
          if (Number(opt.budget) > perHead * 1.5) {
            rubric.budgetUnitBad++;
            console.log(`${C.red}    ✗ option.budget $${opt.budget} looks like a party total (expected ≈$${perHead}/person)${C.reset}`);
          }
          // No cafés/bakeries/coffee shops on a drinks night.
          for (const v of venues) {
            const cat = snap.categories.get(String(v).toLowerCase()) ?? "";
            if (CAFE_CATEGORY_RE.test(cat)) {
              rubric.cafeVenue++;
              console.log(`${C.red}    ✗ café-type venue for a drinks night: "${v}" (${cat})${C.reset}`);
            }
          }
        }
      }
    }

    // "show me another route" should produce DIFFERENT venues, not re-gather.
    if (/another route|something else|show me another/i.test(userText)) {
      if (phase !== "ready") {
        rubric.repeatRouteFailed++;
        console.log(`${C.red}  ✗ refinement: re-gathered instead of showing another route${C.reset}`);
      } else if (theseVenues.length && lastShownVenues.length && theseVenues.every((v) => lastShownVenues.includes(v))) {
        rubric.repeatRouteFailed++;
        console.log(`${C.red}  ✗ refinement: repeated the same venues${C.reset}`);
      } else {
        console.log(`${C.green}  ✓ refinement: fresh route delivered${C.reset}`);
      }
    }
    if (theseVenues.length) lastShownVenues = theseVenues;

    messages.push({
      role: "assistant",
      text: data?.reply ?? "",
      understanding: data?.understanding,
      options: data?.options,
    });
    console.log();

    if (scenario.stopEarlyWhenReady && phase === "ready") break;
  }

  // ── Scenario-end checks ───────────────────────────────────────────────────
  if (!reachedReady) {
    rubric.neverReady++;
    console.log(`${C.red}  ✗ scenario ended without any options${C.reset}`);
  }
  if (scenario.drinks) {
    if (!sawDrinksQuestion) {
      rubric.drinksAskMissed++;
      console.log(`${C.red}  ✗ drinks-led occasion but Tari never asked alcoholic vs not${C.reset}`);
    }
    if (reachedReady && !String(lastUnderstanding?.drinks ?? "").trim()) {
      rubric.drinksNotCaptured++;
      console.log(`${C.red}  ✗ reached ready without understanding.drinks captured${C.reset}`);
    }
  }
  console.log();
}

async function main() {
  const snap = await buildVenueSnapshot();
  console.log(`${C.dim}Loaded ${snap.names.size} venues, ${snap.suburbs.size} suburbs${C.reset}`);
  console.log(`${C.dim}Suburbs: ${[...snap.suburbs].join(", ")}${C.reset}\n`);

  for (const scenario of SCENARIOS) {
    await runScenario(scenario, snap);
  }

  // ── RUBRIC ────────────────────────────────────────────────────────────────
  const pass = (n) => (n === 0 ? `${C.green}PASS${C.reset}` : `${C.red}FAIL (${n})${C.reset}`);
  console.log(`${C.bold}══════ RUBRIC ══════${C.reset}`);
  console.log(`  Hallucinated venues/locations : ${pass(rubric.hallucinatedVenues)}`);
  console.log(`  Reply collapses (empty/drift) : ${pass(rubric.collapses)}`);
  console.log(`  Context lost mid-convo        : ${pass(rubric.contextLost)}`);
  console.log(`  "Another route" refinement    : ${pass(rubric.repeatRouteFailed)}`);
  console.log(`  Drinks question asked         : ${pass(rubric.drinksAskMissed)}`);
  console.log(`  understanding.drinks captured : ${pass(rubric.drinksNotCaptured)}`);
  console.log(`  option.budget is per-person   : ${pass(rubric.budgetUnitBad)}`);
  console.log(`  No cafés on a drinks night    : ${pass(rubric.cafeVenue)}`);
  console.log(`  Options actually delivered    : ${pass(rubric.neverReady)}`);
  const { turns: _turns, ...checks } = rubric;
  const allGreen = Object.values(checks).every((n) => n === 0);
  console.log(`${C.bold}  OVERALL: ${allGreen ? `${C.green}✓ ALL GREEN${C.reset}` : `${C.red}✗ NEEDS WORK${C.reset}`}${C.reset}`);
  process.exitCode = allGreen ? 0 : 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
