-- ════════════════════════════════════════════════════════════════════════════
-- Venue self-serve, part 2: time-boxed promos an owner posts themselves.
--
-- Structured, NOT free text: the app has to answer "is this live right now?"
-- server-side (see get_live_promos in 20260804030000) before a promo can nudge
-- venue ranking or reach the itinerary prompt. A `promo_text` column could not
-- do that, and an expired-but-still-quoted happy hour is worse than no promo.
--
-- Everything an owner writes lands as 'pending' and an admin approves it —
-- the same queue shape as restaurant_photos (20260327153000) — because promo
-- text is read by users AND fed to the LLM, so it is untrusted input twice over.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.venue_promos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 60),
  details TEXT CHECK (details IS NULL OR char_length(details) <= 160),
  starts_at DATE NOT NULL DEFAULT current_date,
  ends_at DATE NOT NULL,
  -- NULL = every day. 0 = Monday … 6 = Sunday, matching open_hours.day_of_week
  -- and getCurrentDayOfWeek() in lib/occupancy.ts. Do not introduce a second
  -- numbering scheme — the two are compared against the same clock.
  days_of_week SMALLINT[],
  -- NULL start_time = all day (an end_time without a start is meaningless).
  start_time TIME,
  end_time TIME,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  moderated_at TIMESTAMPTZ,
  moderated_by UUID REFERENCES auth.users(id),
  CHECK (ends_at >= starts_at),
  -- 90-day ceiling on purpose: forces owners to re-post rather than leaving a
  -- two-year-old "happy hour" the AI keeps quoting to users.
  CHECK (ends_at <= starts_at + 90),
  CHECK (start_time IS NOT NULL OR end_time IS NULL),
  CHECK (days_of_week IS NULL OR (
    array_length(days_of_week, 1) BETWEEN 1 AND 7
    AND days_of_week <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::SMALLINT[]
  ))
);

CREATE INDEX IF NOT EXISTS idx_venue_promos_live
  ON public.venue_promos(restaurant_id) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS idx_venue_promos_status ON public.venue_promos(status);

ALTER TABLE public.venue_promos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage venue promos"
  ON public.venue_promos FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

-- USING (no status filter) so an owner sees their own pending/rejected promos in
-- the portal; WITH CHECK pins every owner write back to 'pending', so editing a
-- live promo re-queues it for moderation and an owner can never self-approve.
CREATE POLICY "Owners manage own venue promos"
  ON public.venue_promos FOR ALL
  USING (public.owns_venue(restaurant_id))
  WITH CHECK (public.owns_venue(restaurant_id) AND status = 'pending');

CREATE POLICY "Auth read approved promos"
  ON public.venue_promos FOR SELECT TO authenticated
  USING (status = 'approved');

-- Explicit: 20260720010000 made table/column grants the real gate on this
-- schema, so don't lean on defaults. anon gets nothing here — guests read
-- promos only through get_live_promos(), which is SECURITY DEFINER.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.venue_promos TO authenticated;
GRANT ALL ON public.venue_promos TO service_role;
REVOKE ALL ON public.venue_promos FROM anon;
