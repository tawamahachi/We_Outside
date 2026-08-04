import { supabase } from "./supabase";

/**
 * Venue promos — owner-posted, admin-approved, time-boxed offers.
 *
 * Read side mirrors lib/occupancy.ts: one unfiltered call for the whole city,
 * keyed by restaurant id, overlaid onto venues the caller already has. Write
 * side mirrors lib/photos.ts: everything an owner writes lands as "pending"
 * (enforced by RLS, not by this file) and an admin approves it.
 *
 * The `(supabase as any)` casts are because venue_promos / venue_owners /
 * get_live_promos post-date the last lib/database.types.ts generation (that
 * file is generated, never hand-edited). Drop the casts after the next
 * `supabase gen types` run — the exported interfaces below are the real shapes.
 */

export interface LivePromo {
  restaurantId: string;
  title: string;
  details: string | null;
  endsAt: string;
}

export interface VenuePromo {
  id: string;
  restaurant_id: string;
  title: string;
  details: string | null;
  starts_at: string;
  ends_at: string;
  /** 0 = Monday … 6 = Sunday, matching open_hours.day_of_week. null = every day. */
  days_of_week: number[] | null;
  start_time: string | null;
  end_time: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  restaurants?: { name: string; slug: string } | null;
}

export interface VenueClaim {
  id: string;
  user_id: string;
  restaurant_id: string;
  status: "pending" | "approved" | "rejected";
  contact_name: string | null;
  contact_phone: string | null;
  note: string | null;
  created_at: string;
  restaurants?: { name: string; slug: string } | null;
}

/** Longest promo line we will put in front of the LLM or in a UI chip. */
const PROMO_LINE_MAX = 120;

/** Index = the stored value: 0 = Monday, matching open_hours.day_of_week. */
export const PROMO_DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "Wed, Fri · 17:00–19:00 · until 2026-09-30" — the whole window on one line. */
export function describePromoWindow(promo: VenuePromo): string {
  const days = promo.days_of_week?.length
    ? promo.days_of_week.map((d) => PROMO_DAY_LABELS[d] ?? "?").join(", ")
    : "Every day";
  const time = promo.start_time
    ? `${promo.start_time.slice(0, 5)}–${promo.end_time ? promo.end_time.slice(0, 5) : "close"}`
    : "All day";
  return `${days} · ${time} · until ${promo.ends_at}`;
}

/** Control characters — the only thing that can break out of a single line. */
const CONTROL_CHARS = new RegExp("[" + String.fromCharCode(0) + "-" + String.fromCharCode(31) + String.fromCharCode(127) + "]+", "g");

/** Prompt/markup delimiters the model or a chip could key off. */
const PROMPT_DELIMITERS = /[`{}<>|\\]/g;

/**
 * Collapse an owner-authored promo into one safe single-line string.
 *
 * This is a trust boundary, not cosmetics: promo text is written by venue staff
 * and ends up inside the curate-vibe prompt, so anything that could restructure
 * that prompt is stripped here. Admin approval is the first gate, this is the
 * second, and the prompt itself labels the value as data (see curate-vibe).
 */
export function formatPromoLine(
  promo: Pick<LivePromo, "title" | "details"> | null | undefined,
): string {
  if (!promo) return "";

  const clean = (value: string | null | undefined): string =>
    (value ?? "")
      .replace(CONTROL_CHARS, " ")
      .replace(PROMPT_DELIMITERS, "")
      .replace(/\s+/g, " ")
      .trim();

  const title = clean(promo.title);
  if (!title) return "";

  const details = clean(promo.details);
  const line = details ? `${title} — ${details}` : title;

  return line.length > PROMO_LINE_MAX
    ? `${line.slice(0, PROMO_LINE_MAX - 1).trimEnd()}…`
    : line;
}

/**
 * Every promo that is live right this minute, keyed by restaurant id.
 *
 * The window logic (date range, weekday, time-of-day, Africa/Harare) lives in
 * the get_live_promos RPC so the client clock can never disagree with what the
 * planner ranked on. Never throws — a promo is decoration on every surface that
 * uses it, so a failed fetch degrades to "no promos", never to a broken feed.
 */
export async function getLivePromos(): Promise<Map<string, LivePromo>> {
  const { data, error } = await (supabase as any).rpc("get_live_promos");

  if (error || !data) return new Map();

  const byRestaurant = new Map<string, LivePromo>();
  for (const row of data as any[]) {
    if (!row?.restaurant_id || byRestaurant.has(row.restaurant_id)) continue;
    byRestaurant.set(row.restaurant_id, {
      restaurantId: row.restaurant_id,
      title: row.title,
      details: row.details ?? null,
      endsAt: row.ends_at,
    });
  }

  return byRestaurant;
}

// ─── Owner side ──────────────────────────────────────────────────────────────

/** Venue claims for the signed-in user (RLS scopes the read to their own rows). */
export async function listMyVenues(): Promise<
  Array<{ restaurantId: string; name: string; slug: string; status: VenueClaim["status"] }>
> {
  const { data, error } = await (supabase as any)
    .from("venue_owners")
    .select("restaurant_id, status, restaurants(name, slug)")
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message ?? "Failed to load your venues.");

  return (data ?? []).map((row: any) => ({
    restaurantId: row.restaurant_id,
    name: row.restaurants?.name ?? "Unknown venue",
    slug: row.restaurants?.slug ?? "",
    status: row.status,
  }));
}

export async function requestVenueClaim(params: {
  restaurantId: string;
  contactName?: string;
  contactPhone?: string;
  note?: string;
}): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to claim a venue.");

  const { error } = await (supabase as any).from("venue_owners").insert({
    user_id: user.id,
    restaurant_id: params.restaurantId,
    contact_name: params.contactName?.trim() || null,
    contact_phone: params.contactPhone?.trim() || null,
    note: params.note?.trim() || null,
  });

  if (error) {
    // The (user_id, restaurant_id) unique index is the "already claimed" signal.
    if (error.code === "23505") {
      throw new Error("You already have a claim on this venue.");
    }
    throw new Error(error.message ?? "Failed to submit claim.");
  }
}

/** Every promo for a venue, any status — the owner's own management list. */
export async function listVenuePromos(restaurantId: string): Promise<VenuePromo[]> {
  const { data, error } = await (supabase as any)
    .from("venue_promos")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message ?? "Failed to load promos.");
  return (data ?? []) as VenuePromo[];
}

export async function createPromo(params: {
  restaurantId: string;
  title: string;
  details?: string;
  startsAt: string;
  endsAt: string;
  daysOfWeek?: number[] | null;
  startTime?: string | null;
  endTime?: string | null;
}): Promise<VenuePromo> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to post a promo.");

  const { data, error } = await (supabase as any)
    .from("venue_promos")
    .insert({
      restaurant_id: params.restaurantId,
      title: params.title.trim(),
      details: params.details?.trim() || null,
      starts_at: params.startsAt,
      ends_at: params.endsAt,
      days_of_week: params.daysOfWeek?.length ? params.daysOfWeek : null,
      start_time: params.startTime || null,
      // An end without a start is meaningless (and the table CHECKs it).
      end_time: params.startTime ? params.endTime || null : null,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (error || !data) throw new Error(error?.message ?? "Failed to save promo.");
  return data as VenuePromo;
}

export async function deletePromo(promoId: string): Promise<void> {
  const { error } = await (supabase as any).from("venue_promos").delete().eq("id", promoId);
  if (error) throw new Error(error.message ?? "Failed to delete promo.");
}

// ─── Admin moderation ────────────────────────────────────────────────────────
// Same signatures as listPendingRestaurantPhotos / moderateRestaurantPhoto so
// app/admin/promos.tsx and app/admin/owners.tsx stay copies of admin/photos.tsx.

export async function listPendingPromos(): Promise<VenuePromo[]> {
  const { data, error } = await (supabase as any)
    .from("venue_promos")
    .select("*, restaurants(name, slug)")
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message ?? "Failed to load pending promos.");
  return (data ?? []) as VenuePromo[];
}

export async function moderatePromo(
  promoId: string,
  status: "approved" | "rejected",
): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await (supabase as any)
    .from("venue_promos")
    .update({
      status,
      moderated_at: new Date().toISOString(),
      moderated_by: user?.id ?? null,
    })
    .eq("id", promoId);

  if (error) throw new Error(error.message ?? "Failed to update promo status.");
}

export async function listPendingClaims(): Promise<VenueClaim[]> {
  const { data, error } = await (supabase as any)
    .from("venue_owners")
    .select("*, restaurants(name, slug)")
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message ?? "Failed to load pending claims.");
  return (data ?? []) as VenueClaim[];
}

export async function moderateClaim(
  claimId: string,
  status: "approved" | "rejected",
): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await (supabase as any)
    .from("venue_owners")
    .update({
      status,
      moderated_at: new Date().toISOString(),
      moderated_by: user?.id ?? null,
    })
    .eq("id", claimId);

  if (error) throw new Error(error.message ?? "Failed to update claim status.");
}
