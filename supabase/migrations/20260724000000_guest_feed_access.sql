-- ════════════════════════════════════════════════════════════════════════════
-- Guest browsing: open ONLY the metered feed RPCs (get_venue_feed/get_map_feed)
-- to the anon role, with stricter per-IP metering. Lets signed-out visitors see
-- the home list and map pins; every premium surface prompts sign-in client-side.
--
-- Everything else stays exactly as 20260720000000/010000/020000 left it:
--   * detail/menus: base-table RLS is TO authenticated (getRestaurantBySlug path)
--   * match_venues (RAG): EXECUTE still revoked from anon → home falls back to
--     its seeded shuffle
--   * popularity: popular_times/open_hours RLS TO authenticated → guests get
--     the estimated busyness curve (occupancy.ts merges over empty rows)
-- Both views expose display columns only (menu_raw / sourcing keys were
-- stripped in 20260720010000).
--
-- Guest metering keys on client IP: cf-connecting-ip is set by the edge proxy
-- and not client-forgeable; first x-forwarded-for hop is the fallback. md5()
-- keeps raw IPs out of ai_rate_limits (subject_key is TEXT — no DDL change).
-- As before this is a NUISANCE layer, not the boundary: it fails open on
-- limiter errors and rotating IPs dodges it — the valuable data (menus,
-- sourcing, embeddings) still requires a signed-in JWT.
-- ponytail: 60 pulls / 5 min per IP — a guest session does ~4 (feeds are
-- client-cached); tighten only if abuse shows up in ai_rate_limits.
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.enforce_feed_budget()
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_headers json;
  v_ip text;
  v_key text;
  v_max int;
  v_allowed boolean;
BEGIN
  IF v_uid IS NOT NULL THEN
    v_key := 'feed:' || v_uid::text;
    v_max := 180;
  ELSE
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
    v_ip := coalesce(
      v_headers->>'cf-connecting-ip',
      nullif(split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1), '')
    );
    -- Missing ip (direct/local connections) shares one bucket — fine for dev.
    v_key := 'feed-ip:' || md5(coalesce(v_ip, 'unknown'));
    v_max := 60;
  END IF;

  BEGIN
    SELECT allowed INTO v_allowed
    FROM public.check_and_increment_ai_rate_limit(v_key, v_max, 300);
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

-- anon may call the two feed RPCs. enforce_feed_budget itself needs no anon
-- grant — the SECURITY DEFINER feed functions invoke it as owner.
GRANT EXECUTE ON FUNCTION public.get_venue_feed(uuid, int) TO anon;
GRANT EXECUTE ON FUNCTION public.get_map_feed(uuid, int)   TO anon;
