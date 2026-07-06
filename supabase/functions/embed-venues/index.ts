/**
 * embed-venues — Supabase Edge Function
 *
 * Refreshes venue embeddings for restaurants flagged `needs_reembed`. Invoked
 * hourly by pg_cron via `public.invoke_embed_venues()` (see migration
 * 20260708020000_scheduled_reembed.sql), so embeddings stay fresh without
 * running scripts/generate-embeddings.ts by hand.
 *
 * NOT JWT-gated (verify_jwt = false): called server-to-server over pg_net and
 * authorised by a constant-time `x-embed-secret` check against
 * EMBED_HOOK_SECRET — the same pattern as send-welcome-email.
 *
 * Embedding text comes from ../_shared/venue-embedding-text.ts, a build-time
 * copy of lib/venue-embedding-text.ts (synced by scripts/sync-shared.mjs), so
 * documents embedded here are byte-identical to the other ingestion path.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import {
  buildMenuText,
  buildVenueEmbeddingText,
} from "../_shared/venue-embedding-text.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-embed-secret",
};

const EMBED_HOOK_SECRET = Deno.env.get("EMBED_HOOK_SECRET") ?? "";

// Cap venues per run to stay inside edge-function limits; the hourly cron
// drains any larger backlog across successive runs.
const BATCH_LIMIT = 20;

// Supabase built-in AI session — gte-small, 384-dim (same model as embed-query).
const session = new Supabase.ai.Session("gte-small");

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

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Fail closed: no secret configured → nothing can invoke this.
  const provided = req.headers.get("x-embed-secret") ?? "";
  if (!EMBED_HOOK_SECRET || !constantTimeEqual(provided, EMBED_HOOK_SECRET)) {
    return json({ error: "Unauthorized" }, 401);
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );

    const { data: flagged, error: flagError } = await supabase
      .from("restaurants")
      .select("id")
      .eq("needs_reembed", true)
      .limit(BATCH_LIMIT);

    if (flagError) throw new Error(`flag query failed: ${flagError.message}`);
    if (!flagged?.length) {
      return json({ embedded: 0, skipped: 0, errors: 0, remaining: 0 });
    }

    const ids = flagged.map((r) => r.id);

    const [{ data: venues }, { data: existing }] = await Promise.all([
      supabase
        .from("restaurant_list_view")
        .select(
          "id, name, location, category, rating, cost_per_person, cuisines, vibes, activities",
        )
        .in("id", ids),
      supabase
        .from("venue_embeddings")
        .select("restaurant_id, content_hash")
        .in("restaurant_id", ids),
    ]);

    const existingHashes = new Map<string, string>(
      (existing ?? []).map((r) => [r.restaurant_id, r.content_hash]),
    );

    let embedded = 0;
    let skipped = 0;
    let errors = 0;
    const clearIds: string[] = [];

    for (const venue of venues ?? []) {
      try {
        const menuText = await buildMenuText(supabase, venue.id);
        const contentText = buildVenueEmbeddingText({
          name: venue.name ?? "",
          category: venue.category,
          location: venue.location,
          cuisines: venue.cuisines,
          vibes: venue.vibes,
          activities: venue.activities,
          costPerPerson: venue.cost_per_person,
          rating: venue.rating,
          menuText,
        });
        const contentHash = await sha256Hex(contentText);

        if (existingHashes.get(venue.id) === contentHash) {
          skipped++;
          clearIds.push(venue.id);
          continue;
        }

        const embedding = await session.run(contentText, {
          mean_pool: true,
          normalize: true,
        });

        const { error: upsertError } = await supabase
          .from("venue_embeddings")
          .upsert(
            {
              restaurant_id: venue.id,
              content_hash: contentHash,
              content_text: contentText,
              embedding: JSON.stringify(Array.from(embedding)),
            },
            { onConflict: "restaurant_id" },
          );

        if (upsertError) {
          console.error(`[embed-venues] ${venue.name}: ${upsertError.message}`);
          errors++;
          continue;
        }

        embedded++;
        clearIds.push(venue.id);
      } catch (err) {
        console.error(
          `[embed-venues] ${venue.name}: ${err instanceof Error ? err.message : err}`,
        );
        errors++;
      }
    }

    if (clearIds.length > 0) {
      await supabase
        .from("restaurants")
        .update({ needs_reembed: false })
        .in("id", clearIds);
    }

    const { count: remaining } = await supabase
      .from("restaurants")
      .select("id", { count: "exact", head: true })
      .eq("needs_reembed", true);

    return json({ embedded, skipped, errors, remaining: remaining ?? 0 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[embed-venues] Error:", message);
    return json({ error: message }, 500);
  }
});
