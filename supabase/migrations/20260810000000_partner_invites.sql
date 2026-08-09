-- ════════════════════════════════════════════════════════════════════════════
-- Venue self-serve, part 3: getting a venue INTO the app in the first place.
--
-- 20260804000000 (venue_owners) solved "an owner edits a venue we already
-- list". It cannot do outbound: claiming requires the venue to exist in
-- `restaurants` AND the partner to hold an account. You cannot message a
-- restaurant that isn't in the DB and ask them to sign up before they've
-- agreed to anything.
--
-- This is the missing top of the funnel. An admin generates a link, sends it
-- over WhatsApp, and the restaurant fills in their own details with no account
-- and no sign-in. On approval the draft becomes real `restaurants` +
-- `locations` + `restaurant_photos` rows.
--
-- NOT reused: `submissions` (001_initial_schema) is the public "suggest a spot"
-- inbox — no token, no lat/lng, no photo set, and nothing in the app reads it.
-- Mixing cold user suggestions into the partner queue would make the admin
-- screen answer two different questions.
--
-- NOT reused: `venue_owners`. Ownership is a permission on an existing venue;
-- this is a draft of a venue that does not exist yet. Different lifecycle,
-- different table.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.partner_invites (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Same generator as saved_plans.share_token (20260327153000): 9 random bytes
  -- hex. The token IS the credential — there is no password on this link.
  token         TEXT NOT NULL UNIQUE DEFAULT public.random_share_token(),
  -- NULL  → approving CREATES a venue.
  -- Set   → approving UPDATES that venue, so the same link works for a partner
  --         already listed who wants to fix their own details.
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE SET NULL,
  -- What the admin typed when generating the link, so the partner sees a name
  -- they recognise before they've filled anything in.
  venue_label   TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'sent'
                CHECK (status IN ('sent', 'submitted', 'approved', 'rejected')),
  -- Everything the partner typed, as one JSONB draft. Deliberately NOT twenty
  -- columns mirroring restaurants+locations: until it is approved this is not a
  -- venue, and a staging schema would be a second copy to keep in step forever.
  -- Shape is enforced in lib/partner-intake.ts, which the edge function shares.
  payload       JSONB,
  created_by    UUID REFERENCES auth.users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at  TIMESTAMPTZ,
  moderated_at  TIMESTAMPTZ,
  moderated_by  UUID REFERENCES auth.users(id),
  expires_at    TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '30 days'
);

CREATE INDEX IF NOT EXISTS idx_partner_invites_status ON public.partner_invites(status);

ALTER TABLE public.partner_invites ENABLE ROW LEVEL SECURITY;

-- Admins only, full stop. The partner is anonymous and gets NO policy here:
-- every read and write on their side goes through the `partner-intake` edge
-- function on the service role, which resolves the token first.
--
-- Deliberately no `get_partner_invite(token)` SECURITY DEFINER RPC in the shape
-- of get_shared_plan (20260327153000) — that pattern is read-only, and a
-- partner has to WRITE. One gate (the function) beats two.
CREATE POLICY "Admins manage partner invites"
  ON public.partner_invites FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

-- Coarse grants, RLS is the gate — same split as venue_owners et al.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.partner_invites TO authenticated;
GRANT ALL ON public.partner_invites TO service_role;

-- ─── Menu photos need a kind ────────────────────────────────────────────────
-- Partners upload shots of their printed menu. Those are reference material for
-- whoever types the menu CSV in app/admin/restaurant/[id].tsx — not gallery
-- photos — so they need a kind of their own rather than being filed as
-- 'ambiance' and polluting the venue's picture set.
--
-- Safe to widen: restaurant_photos is only rendered by app/admin/*. The public
-- app takes its cover from kind='hero' via restaurant_list_view and has no
-- photo gallery at all.
ALTER TABLE public.restaurant_photos DROP CONSTRAINT IF EXISTS restaurant_photos_kind_check;
ALTER TABLE public.restaurant_photos ADD CONSTRAINT restaurant_photos_kind_check
  CHECK (kind IN ('ambiance', 'dish', 'hero', 'menu'));
