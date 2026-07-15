-- ════════════════════════════════════════════════════════════════════════════
-- Close live-DB drift: anon could read menu_items + menu_categories directly.
--
-- Found 2026-07-15: the bare anon key received full rows from
--   GET /rest/v1/menu_items   and   GET /rest/v1/menu_categories
-- even though 20260720000000 (applied on the remote per migration list) dropped
-- the "Public read …" policies and left SELECT to `authenticated` only. The
-- other six catalog tables answered anon with zero rows and both views with
-- 42501, so the drift is scoped to the two menu tables — consistent with a
-- permissive policy re-added (or RLS toggled off) through the dashboard,
-- most likely while working on the menus.co.zw import.
--
-- Self-diagnosing and idempotent:
--   1. NOTICE any catalog table with RLS disabled, then re-ENABLE everywhere
--      (no-op when already on). Deliberately no FORCE: restaurant_list_view /
--      map_locations_view rely on owner bypass.
--   2. DROP world-readable SELECT policies (anon/public + USING (true)) on any
--      catalog table — the exact pattern 20260720000000 removed — and, on the
--      two menu tables, DROP every policy not defined by migrations, whatever
--      the dashboard named it. Each drop is NOTICEd for the push log.
--   3. Re-assert the two intended "Auth read" policies verbatim.
-- On a fresh replay (no drift) this prints nothing and changes nothing.
--
-- Guest access is untouched: the anon EXECUTE grants on get_venue_feed /
-- get_map_feed (20260724000000) are function grants, not table policies.
-- ════════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  cat_tables constant text[] := ARRAY[
    'restaurants','locations','open_hours','popular_times',
    'menu_categories','menu_items','reviews','venue_embeddings'
  ];
  -- Every policy migrations define on the two menu tables. Anything else is drift.
  menu_expected constant text[] := ARRAY[
    'Admins manage menu categories','Admins manage menu items',
    'Auth read menu_categories','Auth read menu_items'
  ];
  r record;
  t text;
BEGIN
  -- ── 1. RLS flags: report drift, then re-enable across the catalog ──────────
  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = ANY (cat_tables)
      AND NOT c.relrowsecurity
  LOOP
    RAISE NOTICE 'drift: RLS was DISABLED on public.%', r.relname;
  END LOOP;

  FOREACH t IN ARRAY cat_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;

  -- ── 2a. World-readable SELECT policies on any catalog table ────────────────
  -- USING (true) for anon/public is exactly what 20260720000000 removed; the
  -- intended public-role policies ("Admins manage …", reviews self-service) all
  -- carry restrictive quals, so they never match qual = 'true'.
  FOR r IN
    SELECT tablename, policyname, cmd, roles
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = ANY (cat_tables)
      AND roles && ARRAY['anon','public']::name[]
      AND cmd IN ('SELECT','ALL')
      AND coalesce(qual, '') IN ('true', '(true)')
  LOOP
    RAISE NOTICE 'drift: dropping world-readable policy "%" on public.% (cmd=%, roles=%)',
      r.policyname, r.tablename, r.cmd, r.roles;
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;

  -- ── 2b. Menu tables: drop anything migrations did not define ───────────────
  FOR r IN
    SELECT tablename, policyname, cmd, roles, coalesce(qual, '') AS qual
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('menu_categories','menu_items')
      AND policyname <> ALL (menu_expected)
  LOOP
    RAISE NOTICE 'drift: dropping stray policy "%" on public.% (cmd=%, roles=%, using=%)',
      r.policyname, r.tablename, r.cmd, r.roles, r.qual;
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- ── 3. Re-assert the intended read policies (verbatim from 20260720000000) ───
DROP POLICY IF EXISTS "Auth read menu_categories" ON public.menu_categories;
DROP POLICY IF EXISTS "Auth read menu_items"      ON public.menu_items;

CREATE POLICY "Auth read menu_categories" ON public.menu_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth read menu_items"      ON public.menu_items      FOR SELECT TO authenticated USING (true);
