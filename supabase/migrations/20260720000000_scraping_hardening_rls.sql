-- ════════════════════════════════════════════════════════════════════════════
-- Scraping hardening: gate all venue-catalog reads behind a signed-in JWT.
--
-- Before: every venue table had a `USING (true)` SELECT policy, and both
-- pre-joined views (restaurant_list_view, map_locations_view) were readable by
-- the `anon` role. Because the anon key ships in the client bundle, anyone could
-- hit PostgREST directly (no account) and bulk-export the entire catalog: every
-- menu item + price, the Google-sourced location intel (place_id, google_cid,
-- emails, owner), and the per-venue embedding text.
--
-- After: reads require the `authenticated` role. Sign-in is already mandatory in
-- the app, so legit users are unaffected; the bare anon key can no longer read
-- venue data. A scraper must now create an account — which makes the activity
-- attributable, rate-limitable, and bannable (the "slow, detectable, annoying"
-- goal) instead of anonymous.
--
-- Verified unaffected (see audit):
--   * curate-vibe uses a service-role client → bypasses RLS.
--   * shared-plan / poll public routes read via SECURITY DEFINER RPCs
--     (get_shared_plan / get_shared_poll) → bypass RLS.
--   * match_venues (SECURITY INVOKER) is only ever called by authenticated users
--     (in-app) or service_role (curate-vibe) — both still pass.
--   * The landing site is static and never queries Supabase → no SEO impact.
--
-- Fix 2 (page-size cap) is a PostgREST config value, not DDL. Set it in
--   Dashboard → Project Settings → API → "Max rows" = 1000
-- so a single request can't dump a table and Range-walking is forced (slower,
-- more requests, more detectable). Self-hosted equivalent:
--   ALTER ROLE authenticator SET pgrst.db_max_rows = '1000';
--   NOTIFY pgrst, 'reload config';
-- ════════════════════════════════════════════════════════════════════════════

-- ─── 1. Base content tables: public read → authenticated read ────────────────
-- The `Admins manage <x>` FOR ALL policies (20260629000000) are unchanged; RLS
-- OR-combines policies, so admins keep full access. anon now matches no SELECT
-- policy and gets zero rows.

DROP POLICY IF EXISTS "Public read restaurants"      ON public.restaurants;
DROP POLICY IF EXISTS "Public read locations"        ON public.locations;
DROP POLICY IF EXISTS "Public read open_hours"       ON public.open_hours;
DROP POLICY IF EXISTS "Public read popular_times"    ON public.popular_times;
DROP POLICY IF EXISTS "Public read menu_cats"        ON public.menu_categories;
DROP POLICY IF EXISTS "Public read menu_items"       ON public.menu_items;
DROP POLICY IF EXISTS "Public read reviews"          ON public.reviews;
DROP POLICY IF EXISTS "Public read venue_embeddings" ON public.venue_embeddings;

CREATE POLICY "Auth read restaurants"      ON public.restaurants      FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth read locations"        ON public.locations        FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth read open_hours"       ON public.open_hours       FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth read popular_times"    ON public.popular_times    FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth read menu_categories"  ON public.menu_categories  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth read menu_items"       ON public.menu_items       FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth read reviews"          ON public.reviews          FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth read venue_embeddings" ON public.venue_embeddings FOR SELECT TO authenticated USING (true);

-- ─── 2. Pre-joined views: revoke anon, keep authenticated ────────────────────
-- Views run as their owner (postgres) and bypass base-table RLS, so the policy
-- swap above does NOT cover them — the only gate is the role GRANT. Revoke the
-- anon read path explicitly. service_role is unaffected (it bypasses RLS/grants).

REVOKE SELECT ON public.restaurant_list_view FROM anon;
REVOKE SELECT ON public.map_locations_view   FROM anon;

GRANT SELECT ON public.restaurant_list_view TO authenticated;
GRANT SELECT ON public.map_locations_view   TO authenticated;
