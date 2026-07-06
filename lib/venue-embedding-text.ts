/**
 * Pure builder for the text document that gets embedded per venue.
 *
 * Lives in its own module (no supabase/react-native imports) so it can be
 * shared between the app (`lib/venue-search.ts`) and the Node ingestion
 * script (`scripts/generate-embeddings.ts`). Query embeddings and document
 * embeddings must come from the same text shape — keep this the single copy.
 */

/** Data shape expected by buildVenueEmbeddingText — matches restaurant_list_view. */
export interface VenueEmbedData {
  name: string;
  category?: string | null;
  location?: string | null;
  cuisines?: string[] | null;
  vibes?: string[] | null;
  activities?: string[] | null;
  costPerPerson?: number | null;
  rating?: number | null;
  reviewCount?: number | null;
  /** Pre-formatted menu text (categories + items). */
  menuText?: string | null;
}

/**
 * Build a rich text document for a venue that captures its identity for
 * semantic search. The text is structured to give the embedding model a clear
 * understanding of what this venue IS — its name, cuisine, vibe, price point,
 * location, and what's on the menu.
 */
export function buildVenueEmbeddingText(venue: VenueEmbedData): string {
  const parts: string[] = [];

  // Name is the strongest signal
  parts.push(venue.name);

  // Category (e.g. "Restaurant", "Bar & Grill", "Café")
  if (venue.category) parts.push(venue.category);

  // Location / suburb
  if (venue.location) parts.push(`Located in ${venue.location}`);

  // Cuisine tags
  if (venue.cuisines?.length) {
    parts.push(`Cuisines: ${venue.cuisines.join(", ")}`);
  }

  // Vibe tags
  if (venue.vibes?.length) {
    parts.push(`Vibes: ${venue.vibes.join(", ")}`);
  }

  // Activity tags
  if (venue.activities?.length) {
    parts.push(`Activities: ${venue.activities.join(", ")}`);
  }

  // Price signal
  if (venue.costPerPerson != null && venue.costPerPerson > 0) {
    const level =
      venue.costPerPerson <= 8
        ? "budget-friendly"
        : venue.costPerPerson <= 15
          ? "mid-range"
          : "upscale";
    parts.push(`Price: ~$${Math.round(venue.costPerPerson)} per person (${level})`);
  }

  // Rating
  if (venue.rating != null) {
    parts.push(`Rating: ${venue.rating}/5`);
  }

  // Menu — this is what makes RAG powerful for food search.
  // gte-small truncates around 512 tokens, so the caller should keep menu
  // text bounded (see fetchMenuText's per-category item cap).
  if (venue.menuText?.trim()) {
    parts.push(`Menu:\n${venue.menuText}`);
  }

  return parts.join("\n");
}

// ─── Menu text ───────────────────────────────────────────────────────────────

/**
 * Minimal query surface shared by every supabase-js client flavour (app, Node
 * script, Deno edge function) — enough for buildMenuText without coupling this
 * module to a specific client build.
 */
interface MinimalSupabaseClient {
  from(table: string): any;
}

/**
 * Fetch + format a venue's menu into the text block embedded in the document.
 * Formatting lives here (not in each caller) because it is part of the
 * embedded content: if it drifts between ingestion paths, content hashes and
 * embeddings drift with it.
 */
export async function buildMenuText(
  client: MinimalSupabaseClient,
  restaurantId: string,
): Promise<string> {
  const [{ data: cats }, { data: items }] = await Promise.all([
    client
      .from("menu_categories")
      .select("id, name, sort_order")
      .eq("restaurant_id", restaurantId)
      .order("sort_order"),
    client
      .from("menu_items")
      .select("name, price, category_id")
      .eq("restaurant_id", restaurantId),
  ]);

  if (!cats?.length || !items?.length) return "";

  const catMap = new Map<string, { name: string; items: string[] }>();
  for (const c of cats) catMap.set(c.id, { name: c.name, items: [] });

  for (const item of items) {
    const bucket = catMap.get(item.category_id);
    if (bucket) {
      const line = item.price ? `${item.name} $${item.price}` : item.name;
      // Cap items per category to stay under gte-small's ~512-token limit.
      if (bucket.items.length < 10) bucket.items.push(line);
    }
  }

  return Array.from(catMap.values())
    .filter((c) => c.items.length > 0)
    .map((c) => `  [${c.name}]\n    ${c.items.join("\n    ")}`)
    .join("\n");
}
