/**
 * Shared RAG retrieval module for semantic venue search.
 *
 * Every venue-discovery surface in the app (concierge, planner, home feed,
 * food categories, meal finder) imports from here. The flow is:
 *
 *   1. User intent (text) → embed-query Edge Function → 384-dim vector
 *   2. Vector → match_venues Postgres RPC → ranked restaurant_list_view rows
 *      (hard price/location filters applied in SQL — similarity can't do math)
 *   3. Consumer renders rows directly; no follow-up detail fetch needed
 */

import { supabase } from "./supabase";

// Embedding-text builder lives in its own pure module so the Node ingestion
// script can import it without pulling in the react-native supabase client.
export { buildVenueEmbeddingText, type VenueEmbedData } from "./venue-embedding-text";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface VenueSearchResult {
  restaurantId: string;
  restaurantName: string;
  /** Cosine similarity score (0–1, higher = more relevant). */
  similarity: number;
}

/** Full row returned by the match_venues RPC (restaurant_list_view fields). */
export interface VenueMatchRow {
  restaurant_id: string;
  restaurant_name: string;
  slug: string | null;
  location: string | null;
  category: string | null;
  image: string | null;
  rating: number | null;
  cost_per_person: number | null;
  price_level: string | null;
  cuisines: string[] | null;
  vibes: string[] | null;
  activities: string[] | null;
  menu_item_count: number | null;
  similarity: number;
}

export interface VenueSearchOptions {
  /** Maximum number of results to return. Default: 10. */
  limit?: number;
  /**
   * Minimum cosine similarity threshold. Default: 0.3. Note gte-small
   * similarities run high — this only trims degenerate matches; hard
   * constraints belong in maxPrice/location.
   */
  threshold?: number;
  /** Restaurant IDs to exclude (e.g. venues already shown to user). */
  excludeIds?: string[];
  /** Hard price ceiling (cost_per_person), enforced in SQL. */
  maxPrice?: number;
  /** Hard location substring filter (ILIKE), enforced in SQL. */
  location?: string;
}

// ─── Embed a query string ────────────────────────────────────────────────────

/**
 * Convert a text query into a 384-dim embedding vector by calling the
 * embed-query Edge Function (which uses Supabase's built-in gte-small model).
 */
async function embedQuery(text: string): Promise<number[]> {
  const { data, error } = await supabase.functions.invoke("embed-query", {
    body: { text },
  });

  if (error) {
    throw new Error(`[venue-search] embed-query failed: ${error.message}`);
  }

  const embedding = data?.embedding;
  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw new Error("[venue-search] embed-query returned empty embedding");
  }

  return embedding;
}

// ─── Semantic venue search (core) ────────────────────────────────────────────

/**
 * Search the venue database semantically and return full venue rows.
 * Embeds the user's intent as a vector, then ranks venues by pgvector cosine
 * similarity with optional hard price/location filters applied in SQL.
 */
export async function matchVenueRows(
  query: string,
  options: VenueSearchOptions = {},
): Promise<VenueMatchRow[]> {
  const {
    limit = 10,
    threshold = 0.3,
    excludeIds = [],
    maxPrice,
    location,
  } = options;

  // 1. Embed the query text
  const queryEmbedding = await embedQuery(query);

  // 2. Call the match_venues RPC. Request extra results to account for
  // exclusions, then trim client-side.
  const { data, error } = await supabase.rpc("match_venues", {
    query_embedding: `[${queryEmbedding.join(",")}]`,
    match_count: limit + excludeIds.length,
    match_threshold: threshold,
    ...(maxPrice != null ? { max_price: maxPrice } : {}),
    ...(location?.trim() ? { filter_location: location.trim() } : {}),
  });

  if (error) {
    throw new Error(`[venue-search] match_venues RPC failed: ${error.message}`);
  }

  if (!data || !Array.isArray(data)) {
    return [];
  }

  // 3. Filter out excluded IDs and cap at requested limit
  const excludeSet = new Set(excludeIds);
  const rows: VenueMatchRow[] = [];

  for (const row of data as VenueMatchRow[]) {
    if (excludeSet.has(row.restaurant_id)) continue;
    if (rows.length >= limit) break;
    rows.push(row);
  }

  return rows;
}

/**
 * Search venues by intent, returning lightweight id/name/similarity results.
 *
 * Usage:
 * ```ts
 * const results = await searchVenuesByIntent(
 *   "romantic Thai dinner",
 *   { limit: 8, maxPrice: 20, location: "Borrowdale" }
 * );
 * ```
 */
export async function searchVenuesByIntent(
  query: string,
  options: VenueSearchOptions = {},
): Promise<VenueSearchResult[]> {
  const rows = await matchVenueRows(query, options);
  return rows.map((row) => ({
    restaurantId: row.restaurant_id,
    restaurantName: row.restaurant_name,
    similarity: row.similarity,
  }));
}

// ─── Convenience: search and return enriched venue data ─────────────────────

/**
 * Search venues by intent AND return venue detail data keyed by id.
 * The RPC already joins restaurant_list_view, so this is a single round trip.
 */
export async function searchAndFetchVenues(
  query: string,
  options: VenueSearchOptions = {},
): Promise<{
  results: VenueSearchResult[];
  /** Map of restaurant_id → list-view row data (for downstream consumers). */
  venueData: Map<string, Record<string, unknown>>;
}> {
  const rows = await matchVenueRows(query, options);

  const results = rows.map((row) => ({
    restaurantId: row.restaurant_id,
    restaurantName: row.restaurant_name,
    similarity: row.similarity,
  }));

  const venueData = new Map<string, Record<string, unknown>>(
    rows.map((row) => [
      row.restaurant_id,
      // Consumers read list-view field names (venue.name etc.) — alias the
      // RPC's restaurant_* columns back to the view shape.
      { ...row, id: row.restaurant_id, name: row.restaurant_name },
    ]),
  );

  return { results, venueData };
}
