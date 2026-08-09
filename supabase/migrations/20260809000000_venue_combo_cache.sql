-- ════════════════════════════════════════════════════════════════════════════
-- Server-side meal combos: pre-generated per venue so opening a card on the
-- home page is a table read, not a 20-second DeepSeek call.
--
-- The client already warms an on-device cache (lib/ai-planner.ts
-- prefetchRestaurantCombos), but that only helps the second visit and costs the
-- user's rate-limit budget. This table is warmed once for everyone by the
-- warm-combos Edge Function, invoked by pg_cron below.
--
-- Only the app's DEFAULT table shape is cached ($50, 2 people — see
-- WARM_GRID in supabase/functions/warm-combos/index.ts). Anything else still
-- generates live; add grid entries there if the defaults ever move.
--
-- OPERATOR SETUP (run once in the SQL editor; secret must match the
-- WARM_HOOK_SECRET function secret, which curate-vibe also reads):
--   select vault.create_secret(
--     'https://<project-ref>.supabase.co/functions/v1/warm-combos',
--     'warm_fn_url');
--   select vault.create_secret('<long-random-string>', 'warm_hook_secret');
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.venue_combo_cache (
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  budget INTEGER NOT NULL CHECK (budget > 0),
  people INTEGER NOT NULL CHECK (people > 0),
  -- The combos array exactly as curate-vibe returned it. The client runs the
  -- same normaliser over these as over a live response, so no shape guarantee
  -- is needed here beyond "it is the array".
  combos JSONB NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (restaurant_id, budget, people)
);

CREATE INDEX IF NOT EXISTS idx_venue_combo_cache_stale
  ON public.venue_combo_cache(generated_at);

ALTER TABLE public.venue_combo_cache ENABLE ROW LEVEL SECURITY;

-- Read-only for signed-in users; only the warmer (service role) writes. Menu
-- data is authenticated-only across this schema (20260720000000) and these rows
-- are menu data with prices, so anon gets nothing.
CREATE POLICY "Auth read cached combos"
  ON public.venue_combo_cache FOR SELECT TO authenticated
  USING (true);

GRANT SELECT ON public.venue_combo_cache TO authenticated;
GRANT ALL ON public.venue_combo_cache TO service_role;
REVOKE ALL ON public.venue_combo_cache FROM anon;

-- ─── Cron: warm the cache ───────────────────────────────────────────────────

CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.invoke_warm_combos()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
declare
  v_url    text;
  v_secret text;
begin
  -- Nothing stale → don't wake the function (each run costs LLM calls).
  -- 14 days: menus move slowly, and a combo set that never changes reads as
  -- stale to a returning user long before it reads as wrong.
  if not exists (
    select 1
    from public.restaurants r
    where exists (select 1 from public.menu_items mi where mi.restaurant_id = r.id)
      and not exists (
        select 1 from public.venue_combo_cache c
        where c.restaurant_id = r.id
          and c.generated_at > now() - interval '14 days'
      )
    limit 1
  ) then
    return;
  end if;

  begin
    select decrypted_secret into v_url
      from vault.decrypted_secrets where name = 'warm_fn_url' limit 1;
    select decrypted_secret into v_secret
      from vault.decrypted_secrets where name = 'warm_hook_secret' limit 1;
  exception when others then
    v_url := null;
  end;

  -- Vault not configured → skip cleanly; the app still generates on demand.
  if v_url is null or v_url = '' then
    return;
  end if;

  perform net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-warm-secret', coalesce(v_secret, '')
    ),
    body    := '{}'::jsonb
  );
end;
$$;

-- Every 10 minutes at :05 past. The function warms a handful of venues per run
-- (BATCH_LIMIT), so a cold catalogue fills over a few hours and then the
-- staleness guard above keeps the job a no-op until rows age out.
SELECT cron.schedule('warm-combos', '5-59/10 * * * *', 'select public.invoke_warm_combos()');
