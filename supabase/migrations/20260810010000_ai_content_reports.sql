-- ════════════════════════════════════════════════════════════════════════════
-- Reports of offensive / wrong AI output.
--
-- Required, not optional: Google Play's Generative AI policy makes an in-app way
-- to report objectionable AI output a condition of listing an app with
-- user-facing GenAI, and the content-rating questionnaire asks you to point at
-- it. The two surfaces that show model output are the itinerary planner
-- (app/(tabs)/plan.tsx) and the concierge chat (app/(tabs)/concierge.tsx).
--
-- Deliberately just a table, not a moderation queue: the admin portal can read
-- it, and volume at launch will be low enough to read by eye. Give it a status
-- column and an admin screen when someone is actually triaging these daily.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.ai_content_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Which generator produced it. Keep in sync with reportAiContent() in lib/ai-reports.ts.
  surface TEXT NOT NULL CHECK (surface IN ('plan', 'concierge', 'combo')),
  -- Verbatim copy of what the user saw. Snapshotted rather than referenced by id
  -- because plans are regenerated and cached output is evicted — a report that
  -- points at content nobody can read again is useless.
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 8000),
  reason TEXT CHECK (reason IS NULL OR char_length(reason) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_content_reports_recent
  ON public.ai_content_reports(created_at DESC);

-- Same user reporting the same output twice is a double-tap, not two reports.
-- Also the cheap half of spam control: one row per user per distinct output.
CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_content_reports_dedupe
  ON public.ai_content_reports(user_id, md5(content));

ALTER TABLE public.ai_content_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read AI content reports"
  ON public.ai_content_reports FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

-- Insert-only for users, pinned to themselves: nobody files a report as someone
-- else, and nobody edits or deletes one after the fact.
CREATE POLICY "Users file own AI content reports"
  ON public.ai_content_reports FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- SELECT on own rows so the UI can show "already reported" instead of tripping
-- the dedupe index and surfacing a unique-violation error.
CREATE POLICY "Users read own AI content reports"
  ON public.ai_content_reports FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Explicit grants: 20260720010000 made table grants the real gate on this schema,
-- so don't lean on defaults. No UPDATE/DELETE for users, nothing for anon.
GRANT SELECT, INSERT ON public.ai_content_reports TO authenticated;
GRANT ALL ON public.ai_content_reports TO service_role;
REVOKE ALL ON public.ai_content_reports FROM anon;
