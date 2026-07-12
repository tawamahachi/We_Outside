-- ════════════════════════════════════════════════════════════════════════════
-- Scraping hardening, Fix 3: strip the sourcing columns from the read surface.
--
-- After 20260720000000 venue reads require a signed-in JWT, but an authenticated
-- scraper could still lift the columns that let them cheaply rebuild the catalog
-- from scratch:
--   * restaurants.menu_raw            — verbatim menu dump (skips all parsing)
--   * locations.place_id / google_cid — Google Maps join keys (re-scrape source)
--   * locations.emails / owner / complete_address / plus_code / reservations /
--     order_online                    — sourcing metadata the app never renders.
--
-- Postgres has no "revoke one column from a table-wide grant": you REVOKE the
-- table SELECT, then GRANT back only the allowed columns. This hides the columns
-- above from `authenticated` (admins included — their editors never read/write
-- them; confirmed against app/admin/*). anon already sees zero rows via RLS, and
-- service_role keeps full access, so the ETL scripts / edge functions that
-- populate place_id etc. are unaffected.
--
-- The app's own `select('*')` calls on these two tables were narrowed to explicit
-- column lists in the same change — a bare `*` now 403s on a revoked column, so
-- the DB REVOKE is self-enforcing: any future call site that re-adds a sourcing
-- column fails loudly instead of silently leaking.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── restaurants: everything except menu_raw ─────────────────────────────────
REVOKE SELECT ON public.restaurants FROM authenticated;
GRANT  SELECT (
  id, name, slug, description, price_range,
  created_at, updated_at, is_active, needs_reembed,
  cuisines, country, activities, vibes, city
) ON public.restaurants TO authenticated;

-- ─── locations: everything except the Google join keys + sourcing metadata ───
REVOKE SELECT ON public.locations FROM authenticated;
GRANT  SELECT (
  id, restaurant_id, title, address, latitude, longitude,
  category, phone, website, status, google_maps_link, thumbnail,
  timezone, review_count, review_rating, images, about,
  created_at, updated_at, is_active
) ON public.locations TO authenticated;
