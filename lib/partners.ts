/**
 * Partner onboarding — both halves of the flow.
 *
 * Anonymous half (`app/partner/[token].tsx`): every call goes through the
 * `partner-intake` edge function, never a direct table query. `partner_invites`
 * is admin-only at the RLS level on purpose (migration 20260810000000) — the
 * invite token in the body is what authorises the partner, and only the
 * function on the service role can check it.
 *
 * Admin half (`app/admin/partners.tsx`): plain queries, gated by is_app_admin().
 * Signatures deliberately mirror listPendingClaims / moderateClaim in
 * lib/promos.ts so the two admin queues stay copies of each other.
 */
import { Platform } from "react-native";
import { supabase } from "./supabase";
import { getStorageImageUrl } from "./image";
import { buildShareUrl } from "./plans";
import {
  isImageFile,
  toPartnerSlug,
  uploadExt,
  type PartnerPayload,
} from "./partner-intake";

const PHOTO_BUCKET = "restaurant-photos";

/**
 * The URL to send a partner.
 *
 * Deliberately NOT buildShareUrl(): that honours EXPO_PUBLIC_SHARE_BASE_URL,
 * which points share links at the apex domain — and the apex is the *separate*
 * static landing project (landing/vercel.json), a lone index.html with no SPA
 * rewrite. `/partner/<token>` there is a Vercel 404 before our code ever runs.
 *
 * `/partner/*` only resolves on this Expo deployment (app./portal.weoutside.co.zw),
 * whose vercel.json rewrites everything to index.html for expo-router to route
 * client-side. An admin generating a link is by definition already on that
 * origin, so window.location is the one source that is always right — including
 * on localhost, where a hardcoded production base would be wrong.
 *
 * The one correction: admins work on the PORTAL host, but a partner should be
 * sent to the public app host. Same deployment, but portal.* is noindexed and
 * app/_layout.tsx routes it as the admin surface, so a link that says "portal"
 * is both the wrong first impression and one layout bug away from dumping a
 * restaurant on an admin sign-in card. Swap the subdomain, leave every other
 * origin (app.*, localhost, previews) untouched.
 */
export function partnerInviteUrl(token: string): string {
  const path = `/partner/${token}`;
  if (
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    window.location?.origin
  ) {
    return `${window.location.origin.replace("://portal.", "://app.")}${path}`;
  }
  return buildShareUrl(path);
}

export interface PartnerInvite {
  id: string;
  token: string;
  restaurant_id: string | null;
  venue_label: string;
  status: "sent" | "submitted" | "approved" | "rejected";
  payload: PartnerPayload | null;
  created_at: string;
  submitted_at: string | null;
  expires_at: string;
}

// ─── Anonymous side (no session) ─────────────────────────────────────────────

async function callIntake<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("partner-intake", { body });

  // A non-2xx from an edge function surfaces as `error` with the useful message
  // buried in the response body — dig it out so the partner sees "This link is
  // no longer active" rather than "Edge Function returned a non-2xx status".
  if (error) {
    const detail = await (error as any)?.context?.json?.().catch(() => null);
    throw new Error(detail?.error ?? error.message ?? "Something went wrong.");
  }
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as T;
}

export interface PartnerFormState {
  venueLabel: string;
  status: string;
  draft: Partial<PartnerPayload> | null;
}

export function loadPartnerInvite(token: string): Promise<PartnerFormState> {
  return callIntake<PartnerFormState>({ action: "load", token });
}

export function submitPartnerInvite(
  token: string,
  payload: Partial<PartnerPayload>,
): Promise<{ ok: true }> {
  return callIntake<{ ok: true }>({ action: "submit", token, payload });
}

export interface PartnerUpload {
  uri: string;
  /** Original filename from the picker — the only reliable source of the type. */
  name?: string | null;
  mimeType?: string | null;
}

/**
 * Upload one file straight to storage using a short-lived signed URL minted by
 * the edge function. Deliberately not base64-through-the-function: a menu PDF
 * runs to several MB and base64 adds a third on top.
 *
 * The extension comes from `uploadExt`, not from the uri: on web the picker
 * hands back a `data:` URI, and the old `uri.split(".").pop()` turned the whole
 * base64 blob into the "extension" — which the server then rejected. That was
 * the upload failure.
 */
export async function uploadPartnerPhoto(
  token: string,
  file: PartnerUpload,
): Promise<string> {
  const ext = uploadExt(file);
  if (!ext) {
    throw new Error(
      `We can't read that file type. Send a photo, PDF, CSV or Word/Excel file.`,
    );
  }

  const signed = await callIntake<{ path: string; token: string }>({
    action: "uploadUrl",
    token,
    ext,
  });

  const blob = await (await fetch(file.uri)).blob();
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .uploadToSignedUrl(signed.path, signed.token, blob, {
      // Without this a PDF is stored as application/octet-stream and the admin
      // gets a download prompt instead of the file opening in a tab.
      contentType: file.mimeType || blob.type || undefined,
    });

  if (error) throw new Error(error.message ?? "Upload failed.");
  return signed.path;
}

/** Public URL for a path collected during intake (the bucket is public-read). */
export function partnerPhotoUrl(path: string): string {
  return getStorageImageUrl(PHOTO_BUCKET, path);
}

// ─── Admin side ──────────────────────────────────────────────────────────────

export async function createPartnerInvite(params: {
  venueLabel: string;
  restaurantId?: string | null;
}): Promise<PartnerInvite> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await (supabase as any)
    .from("partner_invites")
    .insert({
      venue_label: params.venueLabel.trim(),
      restaurant_id: params.restaurantId ?? null,
      created_by: user?.id ?? null,
    })
    .select("*")
    .single();

  if (error || !data) throw new Error(error?.message ?? "Failed to create invite.");
  return data as PartnerInvite;
}

/** Live links plus anything waiting on review — the whole working set. */
export async function listPartnerInvites(): Promise<PartnerInvite[]> {
  const { data, error } = await (supabase as any)
    .from("partner_invites")
    .select("*")
    .in("status", ["sent", "submitted"])
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message ?? "Failed to load partner invites.");
  return (data ?? []) as PartnerInvite[];
}

export async function rejectPartnerInvite(inviteId: string): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await (supabase as any)
    .from("partner_invites")
    .update({
      status: "rejected",
      moderated_at: new Date().toISOString(),
      moderated_by: user?.id ?? null,
    })
    .eq("id", inviteId);

  if (error) throw new Error(error.message ?? "Failed to reject submission.");
}

/**
 * Turn an approved submission into a real venue.
 *
 * The writes are the same three the admin wizard does by hand
 * (components/admin/AddVenueWizard.tsx) — restaurants, then locations, then
 * restaurant_photos — so an approved partner venue is indistinguishable from
 * one an admin typed in.
 *
 * ponytail: four sequential statements, not a transaction. Postgres has no
 * multi-statement transaction over PostgREST, and the failure mode is a venue
 * row with no branch, which the admin is already looking at and can fix in the
 * editor. Move it into an RPC if that stops being true.
 */
export async function approvePartnerInvite(invite: PartnerInvite): Promise<string> {
  const payload = invite.payload;
  if (!payload) throw new Error("This invite has no submission to approve.");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to approve submissions.");

  const venueFields = {
    name: payload.name,
    description: payload.description || null,
    price_range: payload.priceRange || null,
    cuisines: payload.cuisines,
    vibes: payload.vibes,
    activities: payload.activities,
    is_active: true,
  };

  let restaurantId = invite.restaurant_id;

  if (restaurantId) {
    const { error } = await (supabase as any)
      .from("restaurants")
      .update(venueFields)
      .eq("id", restaurantId);
    if (error) throw new Error(error.message ?? "Failed to update the venue.");
  } else {
    // slug is UNIQUE and the partner never sees it — derive it here, and suffix
    // on collision rather than failing an approval the admin already decided.
    const base = toPartnerSlug(payload.name);
    const { data: taken } = await (supabase as any)
      .from("restaurants")
      .select("slug")
      .like("slug", `${base}%`);
    const used = new Set((taken ?? []).map((r: { slug: string }) => r.slug));
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;

    const { data, error } = await (supabase as any)
      .from("restaurants")
      .insert({ ...venueFields, slug })
      .select("id")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to create the venue.");
    restaurantId = data.id as string;
  }

  // One branch, matching what the form collects. Multi-branch venues get their
  // extra locations added in the admin editor.
  if (payload.address || payload.latitude !== null) {
    const { error } = await (supabase as any).from("locations").insert({
      restaurant_id: restaurantId,
      title: payload.name,
      address: payload.address || null,
      latitude: payload.latitude,
      longitude: payload.longitude,
      category: payload.category || null,
      phone: payload.phone || null,
      website: payload.website || null,
      status: "active",
      is_active: true,
    });
    if (error) throw new Error(error.message ?? "Failed to create the branch.");
  }

  // Only images become restaurant_photos rows — a menu PDF or CSV in there is a
  // broken <Image> in every gallery that reads the table. The documents stay in
  // the invite payload, where app/admin/partners.tsx links them for download.
  const imagePhotos = payload.photos.filter((photo) => isImageFile(photo.path));

  if (imagePhotos.length) {
    // user_id is NOT NULL and the partner has no account — attribute the photos
    // to the approving admin, which is who actually vouched for them. Status is
    // 'approved' for the same reason: this call IS the moderation step.
    const { error } = await (supabase as any).from("restaurant_photos").insert(
      imagePhotos.map((photo) => ({
        restaurant_id: restaurantId,
        user_id: user.id,
        storage_path: photo.path,
        image_url: partnerPhotoUrl(photo.path),
        kind: photo.kind,
        status: "approved",
        moderated_at: new Date().toISOString(),
      })),
    );
    if (error) throw new Error(error.message ?? "Failed to attach the photos.");
  }

  const { error: inviteError } = await (supabase as any)
    .from("partner_invites")
    .update({
      status: "approved",
      restaurant_id: restaurantId,
      moderated_at: new Date().toISOString(),
      moderated_by: user.id,
    })
    .eq("id", invite.id);
  if (inviteError) throw new Error(inviteError.message ?? "Failed to close the invite.");

  return restaurantId as string;
}
