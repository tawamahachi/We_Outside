-- ════════════════════════════════════════════════════════════════════════════
-- Venue self-serve, part 4: the one read path for "what is on offer right now".
--
-- Every promo surface (home feed pill, itinerary ranking boost, curate-vibe
-- prompt line, concierge chip) consumes this single unfiltered call and keys
-- the result by restaurant_id — the same shape getMapPopularitySnapshot()
-- already uses for live pulse. At pilot scale the whole city's live promos are
-- a few dozen rows, so there is no per-venue query, no pagination and no cache
-- layer to keep warm.
--
-- SECURITY DEFINER so guests (who read the feed via get_venue_feed's anon grant,
-- 20260724000000) can see promo badges without any table grant on venue_promos.
-- It returns only already-approved, currently-live rows, so there is nothing
-- here an authenticated user could not read through RLS anyway.
--
-- Africa/Harare everywhere: same clock the AI credit reset uses. Evaluating a
-- Zimbabwean happy hour against the server's UTC clock would shift every window
-- by two hours.
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.get_live_promos()
RETURNS TABLE (
  restaurant_id UUID,
  title TEXT,
  details TEXT,
  ends_at DATE
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH now_local AS (
    SELECT
      (now() AT TIME ZONE 'Africa/Harare')::date AS d,
      (now() AT TIME ZONE 'Africa/Harare')::time AS t,
      -- isodow is 1=Mon..7=Sun; days_of_week is 0=Mon..6=Sun (open_hours' scheme)
      (extract(isodow FROM now() AT TIME ZONE 'Africa/Harare')::int - 1)::smallint AS dow
  )
  SELECT p.restaurant_id, p.title, p.details, p.ends_at
  FROM public.venue_promos p
  JOIN public.restaurants r ON r.id = p.restaurant_id AND r.is_active
  CROSS JOIN now_local n
  WHERE p.status = 'approved'
    AND n.d BETWEEN p.starts_at AND p.ends_at
    AND (p.days_of_week IS NULL OR n.dow = ANY (p.days_of_week))
    AND (
      p.start_time IS NULL
      -- open-ended: runs from start_time to close of day
      OR (p.end_time IS NULL AND n.t >= p.start_time)
      OR (p.end_time >= p.start_time AND n.t BETWEEN p.start_time AND p.end_time)
      -- window crossing midnight (22:00–02:00) — normal for a nightlife app.
      -- ponytail: the day check still uses the CURRENT day, so a Friday-only
      -- 22:00–02:00 promo reads as live 00:00–02:00 Friday, not Saturday. Owners
      -- pick the days they mean; carry the window into the next day only if
      -- late-night promos turn out to be mis-set in practice.
      OR (p.end_time < p.start_time AND (n.t >= p.start_time OR n.t <= p.end_time))
    );
$$;

REVOKE ALL ON FUNCTION public.get_live_promos() FROM public;
GRANT EXECUTE ON FUNCTION public.get_live_promos() TO anon, authenticated, service_role;
