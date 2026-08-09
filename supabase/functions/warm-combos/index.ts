/**
 * warm-combos — Supabase Edge Function
 *
 * Pre-generates meal combos for venues at the app's default table shape and
 * stores them in `venue_combo_cache`, so opening a venue on the home page is a
 * table read instead of a ~20s DeepSeek call. Invoked every 10 minutes by
 * pg_cron via `public.invoke_warm_combos()` (migration 20260809000000).
 *
 * NOT JWT-gated (verify_jwt = false): called server-to-server over pg_net and
 * authorised by a constant-time `x-warm-secret` check against WARM_HOOK_SECRET
 * — the same pattern as embed-venues.
 *
 * It does not talk to DeepSeek itself: it POSTs the same body the app sends to
 * curate-vibe, with the shared secret so curate-vibe skips the per-subject rate
 * limit (this is nobody's quota to spend). One prompt, one parser, one place to
 * fix — see the `generateRestaurantCombos` action there.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-warm-secret",
};

const WARM_HOOK_SECRET = Deno.env.get("WARM_HOOK_SECRET") ?? "";

/** Table shapes worth pre-generating: the app's default party size at the three
 *  budgets people actually pick. Every entry multiplies the LLM spend for the
 *  whole catalogue, so add one only when the analytics justify it. */
const WARM_GRID = [
  { budget: 30, people: 2 },
  { budget: 50, people: 2 },
  { budget: 80, people: 2 },
];

/** Jobs per run. Each is a full LLM round-trip and they run in parallel, so this
 *  is really "how much wall clock per invocation" — raised with the grid so a
 *  cold catalogue still fills overnight rather than over days. */
const BATCH_LIMIT = 8;

/** Rows older than this get regenerated (matches the cron's staleness guard). */
const STALE_AFTER_MS = 14 * 24 * 60 * 60 * 1000;

/** Length-safe constant-time string comparison. */
function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}

/**
 * Menu text in the shape the combo prompt expects. Deliberately byte-compatible
 * with `getMenuContextForRestaurant` in lib/ai-planner.ts — the model sees the
 * same document whether a combo is warmed here or generated live. Keep the two
 * in step; it is 15 lines, not worth a synced shared module.
 */
async function buildMenuContext(
  supabase: ReturnType<typeof createClient>,
  restaurantId: string,
): Promise<string> {
  const [{ data: cats }, { data: items }] = await Promise.all([
    supabase
      .from("menu_categories")
      .select("id, name, sort_order")
      .eq("restaurant_id", restaurantId)
      .order("sort_order"),
    supabase
      .from("menu_items")
      .select("name, price, category_id")
      .eq("restaurant_id", restaurantId),
  ]);

  const byCategory = new Map<string, string[]>();
  for (const c of cats ?? []) byCategory.set(c.id, []);
  for (const item of items ?? []) {
    byCategory
      .get(item.category_id)
      ?.push(item.price ? `${item.name} $${item.price}` : item.name);
  }

  return (cats ?? [])
    .map((c: { id: string; name: string }) => {
      const entries = byCategory.get(c.id) ?? [];
      return `  [${c.name}]\n    ${entries.slice(0, 10).join("\n    ")}`;
    })
    .join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Fail closed: no secret configured → nothing can invoke this.
  const provided = req.headers.get("x-warm-secret") ?? "";
  if (!WARM_HOOK_SECRET || !constantTimeEqual(provided, WARM_HOOK_SECRET)) {
    return json({ error: "Unauthorized" }, 401);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    const { data: venues, error: venueError } = await supabase
      .from("restaurant_list_view")
      .select("id, name, menu_item_count")
      .gt("menu_item_count", 0);
    if (venueError) throw new Error(`venue query failed: ${venueError.message}`);

    // ponytail: reads the whole cache table (one row per venue per grid entry).
    // Paginate if the catalogue ever passes PostgREST's 1000-row default.
    const { data: cached, error: cacheError } = await supabase
      .from("venue_combo_cache")
      .select("restaurant_id, budget, people, generated_at");
    if (cacheError) throw new Error(`cache query failed: ${cacheError.message}`);

    const freshKeys = new Set(
      (cached ?? [])
        .filter(
          (row: { generated_at: string }) =>
            Date.now() - new Date(row.generated_at).getTime() < STALE_AFTER_MS,
        )
        .map(
          (row: { restaurant_id: string; budget: number; people: number }) =>
            `${row.restaurant_id}:${row.budget}:${row.people}`,
        ),
    );

    const todo: Array<{ id: string; name: string; budget: number; people: number }> = [];
    for (const venue of venues ?? []) {
      for (const shape of WARM_GRID) {
        if (freshKeys.has(`${venue.id}:${shape.budget}:${shape.people}`)) continue;
        todo.push({ id: venue.id, name: venue.name ?? "", ...shape });
      }
    }

    // A random window rather than the head of the queue: a venue that fails
    // every time (unparseable menu, model that never returns combos) writes no
    // row, so it stays a candidate forever and would otherwise block the five
    // slots ahead of everyone else for good.
    const start = Math.floor(Math.random() * Math.max(todo.length, 1));
    const batch = [...todo.slice(start), ...todo.slice(0, start)].slice(0, BATCH_LIMIT);
    let warmed = 0;
    let errors = 0;

    await Promise.all(
      batch.map(async (job) => {
        try {
          const menuContext = await buildMenuContext(supabase, job.id);
          if (!menuContext.trim()) return; // menu rows vanished — nothing to warm

          const res = await fetch(`${supabaseUrl}/functions/v1/curate-vibe`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${serviceKey}`,
              "x-warm-secret": WARM_HOOK_SECRET,
            },
            body: JSON.stringify({
              action: "generateRestaurantCombos",
              budget: job.budget,
              people: job.people,
              mealType: "any",
              resolvedName: job.name,
              menuContext,
              preselectedItems: [],
              previousCombos: [],
            }),
          });

          const payload = await res.json();
          const combos = payload?.data?.combos;
          if (!res.ok || !Array.isArray(combos) || combos.length === 0) {
            throw new Error(payload?.error ?? `curate-vibe returned ${res.status}`);
          }

          const { error: upsertError } = await supabase
            .from("venue_combo_cache")
            .upsert(
              {
                restaurant_id: job.id,
                budget: job.budget,
                people: job.people,
                combos,
                generated_at: new Date().toISOString(),
              },
              { onConflict: "restaurant_id,budget,people" },
            );
          if (upsertError) throw new Error(upsertError.message);

          warmed++;
        } catch (err) {
          console.error(
            `[warm-combos] ${job.name}: ${err instanceof Error ? err.message : err}`,
          );
          errors++;
        }
      }),
    );

    return json({ warmed, errors, remaining: Math.max(todo.length - batch.length, 0) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[warm-combos] Error:", message);
    return json({ error: message }, 500);
  }
});
