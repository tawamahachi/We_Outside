-- ════════════════════════════════════════════════════════════════════════════
-- Custom tags: admin-added vibe / cuisine / activity options.
--
-- lib/vibes.ts (vibes) and lib/venue-tags.ts (cuisines, activities) are fixed,
-- code-defined taxonomies — an admin could only toggle those pre-set options
-- onto a venue, never introduce a brand new tag. This table lets an admin add
-- new tag options from the admin portal (Vibes & Tags editor) and remove ones
-- they no longer want, without a code deploy. Built-in tags stay code-defined
-- and are NOT rows here — they remain stable because venue matching (planner,
-- home filter) depends on their exact keys.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.custom_tags (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type       TEXT NOT NULL CHECK (type IN ('vibe', 'cuisine', 'activity')),
  key        TEXT NOT NULL,
  label      TEXT NOT NULL,
  -- Vibe category bucket (aesthetic/setting/energy/occasion); null for cuisine/activity.
  category   TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (type, key)
);

ALTER TABLE public.custom_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage custom tags"
  ON public.custom_tags FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());
