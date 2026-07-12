-- ════════════════════════════════════════════════════════════════════════════
-- Scraping hardening, Fix 4: route bulk catalog reads through metered RPCs and
-- close the direct view path for the `authenticated` role.
--
-- restaurant_list_view / map_locations_view are the cleanest bulk-export target
-- (one GET = the whole pre-joined catalog). After this they're readable only via
-- get_venue_feed() / get_map_feed() — SECURITY DEFINER functions that require a
-- session and throttle per auth.uid() (reusing check_and_increment_ai_rate_limit).
-- Every over-budget or repeated pull is now counted in ai_rate_limits under a
-- `feed:<uid>` key, so a single account hoovering the catalog is visible and
-- bannable.
--
-- The rate limit is a nuisance layer, NOT the security boundary (the JWT is) — so
-- it fails OPEN: if the limiter itself errors, the read is allowed rather than
-- locking users out of the core feed.
--
-- All app callers were rewired to the RPCs in the same change (lib/restaurants.ts,
-- profile.tsx, concierge.ts, ai-planner.ts, occupancy.ts). service_role keeps
-- direct view access, so embed-venues + the embedding scripts are unaffected.
--
-- Accepted ceiling: the base content tables (menu_items, restaurants, locations)
-- remain readable to authenticated users under the row-cap (20260720000000 +
-- Max rows), so a determined scraper can still walk display data slowly. Fully
-- forcing the RPC path for those too would mean routing every read through RPCs
-- (a full data-layer rewrite) — out of scope; the goal is slow/detectable.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Shared metering guard ───────────────────────────────────────────────────
-- 180 pulls / 5 min per user: ~2 orders of magnitude above real usage (the feed
-- is client-cached; concierge/planner are AI-credit gated) but caps a scraper.
-- ponytail: constants inline; lift to a settings row only if we tune per-tier.
CREATE OR REPLACE FUNCTION public.enforce_feed_budget()
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_allowed boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to browse venues.' USING errcode = '28000';
  END IF;

  BEGIN
    SELECT allowed INTO v_allowed
    FROM public.check_and_increment_ai_rate_limit('feed:' || v_uid::text, 180, 300);
    IF NOT v_allowed THEN
      RAISE EXCEPTION 'Too many catalog requests. Slow down and try again shortly.'
        USING errcode = '53400';
    END IF;
  EXCEPTION
    WHEN sqlstate '53400' THEN RAISE;  -- our own rate-limit signal: propagate
    WHEN others THEN NULL;             -- limiter infra failure: fail OPEN (allow)
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_feed_budget() FROM public;
GRANT EXECUTE ON FUNCTION public.enforce_feed_budget() TO authenticated, service_role;

-- ─── 1. get_venue_feed(p_after, p_limit): keyset page, metered ───────────────
-- Keyset on id (the restaurant PK — unique, non-null) so a page can never skip
-- or duplicate a row as the catalog grows past the PostgREST "Max rows" cap.
-- Clients loop, passing the last id as p_after, until a short page. Order is
-- arbitrary-but-stable (random uuids); the client re-applies the trending sort
-- after reassembling all pages. LIMIT is clamped so a caller can't request more
-- than the cap in one shot.
CREATE OR REPLACE FUNCTION public.get_venue_feed(
  p_after uuid DEFAULT NULL,
  p_limit int  DEFAULT 1000
)
RETURNS SETOF public.restaurant_list_view
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.enforce_feed_budget();
  RETURN QUERY
    SELECT * FROM public.restaurant_list_view v
    WHERE p_after IS NULL OR v.id > p_after
    ORDER BY v.id
    LIMIT LEAST(GREATEST(p_limit, 1), 1000);
END;
$$;

-- ─── 2. get_map_feed(p_after, p_limit): keyset page, metered ─────────────────
CREATE OR REPLACE FUNCTION public.get_map_feed(
  p_after uuid DEFAULT NULL,
  p_limit int  DEFAULT 1000
)
RETURNS SETOF public.map_locations_view
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.enforce_feed_budget();
  RETURN QUERY
    SELECT * FROM public.map_locations_view v
    WHERE p_after IS NULL OR v.id > p_after
    ORDER BY v.id
    LIMIT LEAST(GREATEST(p_limit, 1), 1000);
END;
$$;

REVOKE ALL ON FUNCTION public.get_venue_feed(uuid, int) FROM public;
REVOKE ALL ON FUNCTION public.get_map_feed(uuid, int)   FROM public;
GRANT EXECUTE ON FUNCTION public.get_venue_feed(uuid, int) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_map_feed(uuid, int)   TO authenticated, service_role;

-- ─── 3. Close the direct view path for authenticated ─────────────────────────
-- (20260720000000 granted these; the RPCs are now the only way in. service_role
-- and the DEFINER functions above still read the views as owner.)
REVOKE SELECT ON public.restaurant_list_view FROM authenticated;
REVOKE SELECT ON public.map_locations_view   FROM authenticated;

-- ─── 4. match_venues joins restaurant_list_view as INVOKER ───────────────────
-- It would break once authenticated loses view SELECT, so run it as owner. Lock
-- EXECUTE to authenticated/service_role so anon can't use it to bypass the revoke
-- (it returns display rows). curate-vibe calls it with the service-role client.
ALTER FUNCTION public.match_venues(vector, integer, double precision, double precision, text)
  SECURITY DEFINER;
REVOKE ALL ON FUNCTION public.match_venues(vector, integer, double precision, double precision, text)
  FROM public, anon;
GRANT EXECUTE ON FUNCTION public.match_venues(vector, integer, double precision, double precision, text)
  TO authenticated, service_role;
