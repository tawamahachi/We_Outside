CREATE TABLE IF NOT EXISTS public.user_public_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE,
  full_name TEXT,
  avatar_url TEXT,
  city TEXT NOT NULL DEFAULT 'Harare',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_saved_spots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, restaurant_id)
);

CREATE TABLE IF NOT EXISTS public.user_xp_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  source_key TEXT NOT NULL,
  points INTEGER NOT NULL CHECK (points BETWEEN 1 AND 5000),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, source_key)
);

CREATE TABLE IF NOT EXISTS public.user_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  badge_key TEXT NOT NULL,
  badge_name TEXT NOT NULL,
  description TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, badge_key)
);

CREATE INDEX IF NOT EXISTS idx_user_saved_spots_user_id ON public.user_saved_spots(user_id);
CREATE INDEX IF NOT EXISTS idx_user_xp_events_user_id ON public.user_xp_events(user_id);
CREATE INDEX IF NOT EXISTS idx_user_xp_events_created_at ON public.user_xp_events(created_at);
CREATE INDEX IF NOT EXISTS idx_user_badges_user_id ON public.user_badges(user_id);

ALTER TABLE public.user_public_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_saved_spots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_xp_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read profiles"
  ON public.user_public_profiles FOR SELECT
  USING (true);

CREATE POLICY "Users insert own profile"
  ON public.user_public_profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users update own profile"
  ON public.user_public_profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users read own saved spots"
  ON public.user_saved_spots FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own saved spots"
  ON public.user_saved_spots FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own saved spots"
  ON public.user_saved_spots FOR DELETE
  USING (auth.uid() = user_id);

CREATE POLICY "Users read own xp events"
  ON public.user_xp_events FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own xp events"
  ON public.user_xp_events FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Public read badges"
  ON public.user_badges FOR SELECT
  USING (true);

CREATE POLICY "Users insert own badges"
  ON public.user_badges FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own badges"
  ON public.user_badges FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER trg_user_public_profiles_updated
  BEFORE UPDATE ON public.user_public_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE OR REPLACE FUNCTION public.get_monthly_leaderboard(limit_count INTEGER DEFAULT 10)
RETURNS TABLE (
  rank BIGINT,
  user_id UUID,
  full_name TEXT,
  username TEXT,
  avatar_url TEXT,
  xp INTEGER,
  visits INTEGER,
  badges INTEGER
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH month_start AS (
    SELECT date_trunc('month', now()) AS ts
  ),
  monthly_xp AS (
    SELECT e.user_id, COALESCE(SUM(e.points), 0)::INTEGER AS xp
    FROM public.user_xp_events e, month_start m
    WHERE e.created_at >= m.ts
    GROUP BY e.user_id
  ),
  monthly_visits AS (
    SELECT v.user_id, COUNT(*)::INTEGER AS visits
    FROM public.user_visits v, month_start m
    WHERE v.visit_date >= m.ts
    GROUP BY v.user_id
  ),
  monthly_badges AS (
    SELECT b.user_id, COUNT(*)::INTEGER AS badges
    FROM public.user_badges b, month_start m
    WHERE b.awarded_at >= m.ts
    GROUP BY b.user_id
  ),
  ranked AS (
    SELECT
      DENSE_RANK() OVER (
        ORDER BY COALESCE(x.xp, 0) DESC, COALESCE(v.visits, 0) DESC, COALESCE(p.full_name, p.username, 'Explorer')
      ) AS rank,
      p.id AS user_id,
      COALESCE(p.full_name, p.username, 'Explorer') AS full_name,
      p.username,
      p.avatar_url,
      COALESCE(x.xp, 0)::INTEGER AS xp,
      COALESCE(v.visits, 0)::INTEGER AS visits,
      COALESCE(b.badges, 0)::INTEGER AS badges
    FROM public.user_public_profiles p
    LEFT JOIN monthly_xp x ON x.user_id = p.id
    LEFT JOIN monthly_visits v ON v.user_id = p.id
    LEFT JOIN monthly_badges b ON b.user_id = p.id
    WHERE p.city = 'Harare'
  )
  SELECT *
  FROM ranked
  ORDER BY rank ASC, xp DESC, visits DESC
  LIMIT GREATEST(limit_count, 1);
$$;

GRANT EXECUTE ON FUNCTION public.get_monthly_leaderboard(INTEGER) TO anon, authenticated;
