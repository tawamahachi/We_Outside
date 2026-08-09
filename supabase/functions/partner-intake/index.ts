/**
 * partner-intake — Supabase Edge Function
 *
 * Backs the public partner-onboarding form (`app/partner/[token].tsx`): a
 * restaurant we are trying to sign up fills in their own details from a link an
 * admin sent them, with no account and no sign-in.
 *
 * NOT JWT-gated (verify_jwt = false), and unlike the other ungated functions
 * there is no `x-*-secret` header — THE TOKEN IN THE BODY IS THE CREDENTIAL.
 * It is a `random_share_token()` (9 random bytes hex, migration 20260810000000),
 * scoped to one invite and expiring in 30 days. Every action resolves it first
 * and refuses anything already moderated or past `expires_at`.
 *
 * This runs on the service role, so `partner_invites` needs no anon RLS policy
 * and `restaurant-photos` needs no anon storage policy — this function is the
 * single gate. Validation comes from ../_shared/partner-intake.ts, a build-time
 * copy of lib/partner-intake.ts (synced by scripts/sync-shared.mjs), so the
 * form and the server enforce identical rules.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import {
  MAX_PARTNER_PHOTOS,
  validatePartnerPayload,
} from "../_shared/partner-intake.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const PHOTO_BUCKET = "restaurant-photos";
/** Every object this function hands out a URL for lives under this prefix. */
const PHOTO_PREFIX = "partner-intake";
const ALLOWED_EXT = ["jpg", "jpeg", "png", "webp", "heic"];
/** A submitted payload is text only — photos are uploaded out of band. */
const MAX_PAYLOAD_BYTES = 64 * 1024;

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

  try {
    const body = await req.json().catch(() => null);
    const action = String(body?.action ?? "");
    const token = String(body?.token ?? "");

    if (!token) return json({ error: "Missing token." }, 400);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );

    const { data: invite } = await supabase
      .from("partner_invites")
      .select("id, token, restaurant_id, venue_label, status, payload, expires_at")
      .eq("token", token)
      .maybeSingle();

    // One message for "no such token", "expired" and "already dealt with": a
    // stranger poking at tokens learns nothing about which ones exist.
    const usable =
      invite &&
      (invite.status === "sent" || invite.status === "submitted") &&
      new Date(invite.expires_at).getTime() > Date.now();
    if (!usable) {
      return json({ error: "This link is no longer active." }, 404);
    }

    // ─── load ────────────────────────────────────────────────────────────────
    // Prefill for an invite pointed at a venue we already list, so the partner
    // corrects what's there instead of retyping it.
    if (action === "load") {
      let prefill: Record<string, unknown> | null = null;

      if (invite.restaurant_id) {
        const [{ data: venue }, { data: branches }] = await Promise.all([
          supabase
            .from("restaurants")
            .select("name, description, price_range, cuisines, vibes, activities")
            .eq("id", invite.restaurant_id)
            .maybeSingle(),
          supabase
            .from("locations")
            .select("title, address, latitude, longitude, phone, website, category")
            .eq("restaurant_id", invite.restaurant_id)
            .limit(1),
        ]);
        const branch = branches?.[0];
        if (venue) {
          prefill = {
            name: venue.name ?? "",
            description: venue.description ?? "",
            priceRange: venue.price_range ?? "",
            cuisines: venue.cuisines ?? [],
            vibes: venue.vibes ?? [],
            activities: venue.activities ?? [],
            address: branch?.address ?? "",
            latitude: branch?.latitude ?? null,
            longitude: branch?.longitude ?? null,
            phone: branch?.phone ?? "",
            website: branch?.website ?? "",
            category: branch?.category ?? "",
          };
        }
      }

      return json({
        venueLabel: invite.venue_label,
        status: invite.status,
        // A resubmission edits what they sent last time, not a blank form.
        draft: invite.payload ?? prefill,
      });
    }

    // ─── uploadUrl ───────────────────────────────────────────────────────────
    // A signed upload URL rather than base64 through this function: menu photos
    // run to several MB and base64 inflates them by a third, which would put us
    // into request-size limits for no reason. The signature is what authorises
    // the write, so the bucket keeps its authenticated-only INSERT policy.
    if (action === "uploadUrl") {
      const ext = String(body?.ext ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!ALLOWED_EXT.includes(ext)) {
        return json({ error: "Unsupported image type." }, 400);
      }

      const path = `${PHOTO_PREFIX}/${invite.token}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const { data, error } = await supabase.storage
        .from(PHOTO_BUCKET)
        .createSignedUploadUrl(path);

      if (error || !data) {
        return json({ error: error?.message ?? "Could not start upload." }, 500);
      }
      return json({ path: data.path, token: data.token, signedUrl: data.signedUrl });
    }

    // ─── submit ──────────────────────────────────────────────────────────────
    if (action === "submit") {
      const rawPayload = body?.payload;
      if (JSON.stringify(rawPayload ?? null).length > MAX_PAYLOAD_BYTES) {
        return json({ error: "That submission is too large." }, 413);
      }

      const result = validatePartnerPayload(rawPayload);
      if (!result.ok) return json({ error: result.error }, 400);

      // Belt and braces on top of the shared validator: the paths must sit under
      // THIS invite's folder, not just any partner-intake folder.
      const folder = `${PHOTO_PREFIX}/${invite.token}/`;
      if (result.payload.photos.some((p) => !p.path.startsWith(folder))) {
        return json({ error: "Unexpected photo path." }, 400);
      }
      if (result.payload.photos.length > MAX_PARTNER_PHOTOS) {
        return json({ error: "Too many photos." }, 400);
      }

      const { error } = await supabase
        .from("partner_invites")
        .update({
          payload: result.payload,
          status: "submitted",
          submitted_at: new Date().toISOString(),
        })
        .eq("id", invite.id);

      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }

    return json({ error: `Unknown action: ${action}` }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[partner-intake] Error:", message);
    return json({ error: message }, 500);
  }
});
