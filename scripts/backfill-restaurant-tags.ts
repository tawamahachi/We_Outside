/**
 * One-time backfill: classify every restaurant and write structured tags
 * (cuisines / country / activities / vibes) added by
 * supabase/migrations/20260415000000_restaurant_tags.sql.
 *
 * Cuisine / country / activity detection reuses the SAME classifier the app's
 * runtime fallback uses (lib/venue-tags.ts) so stored and runtime tags agree.
 * Vibes use a compact heuristic here (the app's richer deriveVibes() is RN-
 * coupled and stays the display source); the stored vibes column is a
 * queryable / admin-correctable convenience.
 *
 * Run (Node 20+):
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/backfill-restaurant-tags.ts
 * or, with the values already in .env:
 *   node --env-file=.env --import tsx scripts/backfill-restaurant-tags.ts
 */

import { createClient } from "@supabase/supabase-js";
import {
  classifyActivities,
  classifyCuisines,
  cuisineToCountry,
} from "../lib/venue-tags";
import { normalizeVibes } from "../lib/vibes";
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

const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

type AboutSection = { name?: string; options?: Array<{ name?: string; enabled?: boolean }> };

/** Flatten an `about` JSONB blob into a single lowercase signal string. */
function aboutToText(about: unknown): string {
  if (!Array.isArray(about)) return "";
  const parts: string[] = [];
  for (const section of about as AboutSection[]) {
    if (section?.name) parts.push(section.name);
    for (const opt of section?.options ?? []) {
      if (opt?.enabled && opt?.name) parts.push(opt.name);
    }
  }
  return parts.join(" ");
}

/** Compact vibe heuristic — covers the filterable VIBE_CHIPS tokens. */
function deriveVibesLite(name: string, category: string, aboutText: string): string[] {
  const t = `${name} ${category} ${aboutText}`.toLowerCase();
  const v = new Set<string>();
  if (/caf[eé]|coffee|bakery|tea/.test(t)) v.add("cozy");
  if (/bar|pub|lounge|club|nightlife/.test(t)) v.add("lively");
  if (/fine.?dining|fine dining|haute|upscale|romantic|intimate/.test(t)) {
    v.add("romantic");
    v.add("fine dining");
  }
  if (/hotel|resort|rooftop/.test(t)) v.add("upscale");
  if (/family|kids|child|spur|nando/.test(t)) v.add("family");
  if (/garden|outdoor|terrace|patio|al.?fresco|rooftop/.test(t)) v.add("outdoor");
  if (/fast.?food|takeaway|take.?away|street.?food|quick|snack|drive.?thru/.test(t))
    v.add("quick grab");
  if (/grill|steak|braai|bbq|smokehouse/.test(t)) v.add("casual");
  if (/rooftop/.test(t)) v.add("rooftop");
  if (/garden|terrace|patio/.test(t)) v.add("garden");
  if (v.size === 0) v.add("casual");
  // Fold onto the canonical taxonomy so stored vibes always match what the
  // admin chips and home filter use (lib/vibes.ts).
  return normalizeVibes(Array.from(v));
}

async function fetchAll<T>(table: string, columns: string): Promise<T[]> {
  const PAGE = 1000;
  let from = 0;
  let all: T[] = [];
  for (;;) {
    const { data, error } = await db.from(table).select(columns).range(from, from + PAGE - 1);
    if (error) throw error;
    const rows = (data ?? []) as T[];
    all = all.concat(rows);
    if (rows.length < PAGE) break;
    from += PAGE;
  }
  return all;
}

async function main() {
  // --only-missing: classify just restaurants that have no cuisine tag yet
  // (safe for incremental imports — won't clobber hand-curated tags).
  const onlyMissing = process.argv.includes("--only-missing");
  console.log(`Fetching restaurants, locations, and menu items…${onlyMissing ? " (only-missing)" : ""}`);

  const restaurants = await fetchAll<{ id: string; name: string; cuisines: string[] | null }>(
    "restaurants",
    "id, name, cuisines",
  );
  const locations = await fetchAll<{
    restaurant_id: string;
    category: string | null;
    about: unknown;
    review_count: number | null;
  }>("locations", "restaurant_id, category, about, review_count");
  const items = await fetchAll<{ restaurant_id: string; name: string }>(
    "menu_items",
    "restaurant_id, name",
  );

  // Primary location per restaurant = highest review_count.
  const primaryLoc = new Map<string, { category: string | null; about: unknown }>();
  for (const l of locations) {
    const cur = primaryLoc.get(l.restaurant_id);
    if (!cur) primaryLoc.set(l.restaurant_id, { category: l.category, about: l.about });
  }

  const menuByRestaurant = new Map<string, string[]>();
  for (const it of items) {
    const bucket = menuByRestaurant.get(it.restaurant_id) ?? [];
    bucket.push(it.name);
    menuByRestaurant.set(it.restaurant_id, bucket);
  }

  console.log(`Classifying ${restaurants.length} restaurants…`);

  let updated = 0;
  let withCuisine = 0;
  let withActivity = 0;
  const CONCURRENCY = 8;

  for (let i = 0; i < restaurants.length; i += CONCURRENCY) {
    const batch = restaurants.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (r) => {
        if (onlyMissing && (r.cuisines?.length ?? 0) > 0) return;
        const loc = primaryLoc.get(r.id);
        const category = loc?.category ?? "";
        const aboutText = aboutToText(loc?.about);
        const menuNames = (menuByRestaurant.get(r.id) ?? []).join(" ");

        const cuisines = classifyCuisines(r.name, category, menuNames);
        const activities = classifyActivities(r.name, category, aboutText);
        const country = cuisineToCountry(cuisines);
        const vibes = deriveVibesLite(r.name, category, aboutText);

        if (cuisines.length) withCuisine++;
        if (activities.length) withActivity++;

        const { error } = await db
          .from("restaurants")
          .update({ cuisines, country, activities, vibes })
          .eq("id", r.id);
        if (error) {
          console.error(`  ✗ ${r.name}: ${error.message}`);
        } else {
          updated++;
        }
      }),
    );
    process.stdout.write(`\r  ${Math.min(i + CONCURRENCY, restaurants.length)}/${restaurants.length}`);
  }

  console.log(
    `\nDone. Updated ${updated} restaurants — ${withCuisine} got a cuisine tag, ${withActivity} got an activity tag.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
