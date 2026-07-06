/**
 * generate-embeddings.ts
 *
 * Batch-generate venue embeddings and store them in the venue_embeddings table.
 * Uses the embed-query Edge Function (Supabase built-in gte-small, free).
 * Embedding text comes from lib/venue-embedding-text.ts — the SAME builder the
 * app uses, so query and document embeddings stay aligned.
 *
 * Usage:
 *   npm run embed:venues                                    # embed flagged venues
 *   npx tsx scripts/generate-embeddings.ts --all            # force re-embed everything
 *   npx tsx scripts/generate-embeddings.ts --dry-run        # preview without writing
 *
 * Requires EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env
 * (or as environment variables).
 */

import { createClient } from "@supabase/supabase-js";
import { createHash } from "crypto";
import { config } from "dotenv";
import { buildMenuText, buildVenueEmbeddingText } from "../lib/venue-embedding-text";

config(); // load .env

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "❌  Set EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env"
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const args = process.argv.slice(2);
const forceAll = args.includes("--all");
const dryRun = args.includes("--dry-run");

interface VenueRow {
  id: string;
  name: string;
  slug: string | null;
  location: string | null;
  category: string | null;
  rating: number | null;
  review_count: number | null;
  cost_per_person: number | null;
  cuisines: string[] | null;
  vibes: string[] | null;
  activities: string[] | null;
}

// ─── Generate embedding via Edge Function ────────────────────────────────────

async function generateEmbedding(text: string): Promise<number[]> {
  const { data, error } = await supabase.functions.invoke("embed-query", {
    body: { text },
  });

  if (error) throw new Error(`embed-query failed: ${error.message}`);

  const embedding = data?.embedding;
  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw new Error("embed-query returned empty embedding");
  }

  return embedding;
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🔍  Fetching venues from restaurant_list_view...");

  // Fetch all restaurants
  const { data: venues, error: listError } = await supabase
    .from("restaurant_list_view")
    .select(
      "id, name, slug, location, category, rating, review_count, cost_per_person, cuisines, vibes, activities"
    )
    .order("review_count", { ascending: false });

  if (listError || !venues?.length) {
    console.error("❌  Failed to fetch venues:", listError?.message ?? "empty");
    process.exit(1);
  }

  const allVenues = venues as VenueRow[];
  console.log(`📋  Found ${allVenues.length} venues total.`);

  // Fetch existing embeddings (to check content_hash for skip logic)
  const { data: existingEmbeddings } = await supabase
    .from("venue_embeddings")
    .select("restaurant_id, content_hash");

  const existingHashes = new Map<string, string>();
  for (const row of existingEmbeddings ?? []) {
    existingHashes.set(row.restaurant_id, row.content_hash);
  }

  // Filter to only venues that need embedding
  let toEmbed = allVenues;
  if (!forceAll) {
    // Fetch the needs_reembed flag
    const { data: restaurants } = await supabase
      .from("restaurants")
      .select("id, needs_reembed");
    const needsReembed = new Set<string>();
    for (const r of restaurants ?? []) {
      if (r.needs_reembed) needsReembed.add(r.id);
    }
    toEmbed = allVenues.filter((v) => needsReembed.has(v.id));
    console.log(
      `🔄  ${toEmbed.length} venues flagged for (re-)embedding (${allVenues.length - toEmbed.length} unchanged).`
    );
  }

  if (toEmbed.length === 0) {
    console.log("✅  All embeddings are up to date. Nothing to do.");
    return;
  }

  if (dryRun) {
    console.log("\n🏷  DRY RUN — venues that would be embedded:");
    for (const v of toEmbed) {
      console.log(`   • ${v.name} (${v.id})`);
    }
    console.log(`\n📊  Total: ${toEmbed.length} venues`);
    return;
  }

  let embedded = 0;
  let errors = 0;
  // Venues whose content hash is unchanged: no re-embed needed, but their
  // needs_reembed flag must still be cleared or they'd be reprocessed forever.
  const skippedIds: string[] = [];

  for (const venue of toEmbed) {
    try {
      // Fetch menu for this venue (shared formatter — part of the embedded content)
      const menuText = await buildMenuText(supabase, venue.id);

      // Build the embedding text (shared builder — see lib/venue-embedding-text.ts)
      const contentText = buildVenueEmbeddingText({
        name: venue.name,
        category: venue.category,
        location: venue.location,
        cuisines: venue.cuisines,
        vibes: venue.vibes,
        activities: venue.activities,
        costPerPerson: venue.cost_per_person,
        rating: venue.rating,
        menuText,
      });
      const contentHash = createHash("sha256")
        .update(contentText)
        .digest("hex");

      // Skip if content hasn't changed (hash match) — flag cleared in batch below
      if (existingHashes.get(venue.id) === contentHash) {
        skippedIds.push(venue.id);
        continue;
      }

      // Generate embedding
      const embedding = await generateEmbedding(contentText);

      // Upsert into venue_embeddings
      const { error: upsertError } = await supabase
        .from("venue_embeddings")
        .upsert(
          {
            restaurant_id: venue.id,
            content_hash: contentHash,
            content_text: contentText,
            embedding: JSON.stringify(embedding),
          },
          { onConflict: "restaurant_id" }
        );

      if (upsertError) {
        console.error(`  ⚠  ${venue.name}: upsert failed — ${upsertError.message}`);
        errors++;
        continue;
      }

      // Clear the needs_reembed flag
      await supabase
        .from("restaurants")
        .update({ needs_reembed: false })
        .eq("id", venue.id);

      embedded++;
      console.log(
        `  ✅  ${venue.name} (${embedding.length}d, ${contentText.length} chars)`
      );

      // Small delay to avoid overwhelming the Edge Function
      await new Promise((r) => setTimeout(r, 200));
    } catch (err) {
      console.error(
        `  ❌  ${venue.name}: ${err instanceof Error ? err.message : err}`
      );
      errors++;
    }
  }

  // Clear flags for hash-skipped venues in one batch
  if (skippedIds.length > 0) {
    const { error: clearError } = await supabase
      .from("restaurants")
      .update({ needs_reembed: false })
      .in("id", skippedIds);
    if (clearError) {
      console.error(`  ⚠  Failed to clear needs_reembed for skipped venues: ${clearError.message}`);
    }
  }

  console.log(`\n${"═".repeat(60)}`);
  console.log(`📊  Embedding complete!`);
  console.log(`    ✅ Embedded:  ${embedded}`);
  console.log(`    ⏭  Skipped:   ${skippedIds.length} (content unchanged)`);
  console.log(`    ❌ Errors:    ${errors}`);
  console.log(`${"═".repeat(60)}`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
