CREATE TABLE IF NOT EXISTS public.push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL,
  prefs JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_tokens_user_id
  ON public.push_tokens(user_id);

ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own push tokens" ON public.push_tokens;
DROP POLICY IF EXISTS "Users insert own push tokens" ON public.push_tokens;
DROP POLICY IF EXISTS "Users update own push tokens" ON public.push_tokens;
DROP POLICY IF EXISTS "Users delete own push tokens" ON public.push_tokens;

CREATE POLICY "Users read own push tokens"
  ON public.push_tokens FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own push tokens"
  ON public.push_tokens FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own push tokens"
  ON public.push_tokens FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own push tokens"
  ON public.push_tokens FOR DELETE
  USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_push_tokens_updated ON public.push_tokens;
CREATE TRIGGER trg_push_tokens_updated
  BEFORE UPDATE ON public.push_tokens
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TABLE IF NOT EXISTS public.occupancy_report_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  hour SMALLINT NOT NULL CHECK (hour BETWEEN 0 AND 23),
  busyness_pct SMALLINT NOT NULL CHECK (busyness_pct BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_occupancy_report_logs_user_id_created_at
  ON public.occupancy_report_logs(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_occupancy_report_logs_location_id
  ON public.occupancy_report_logs(location_id);

ALTER TABLE public.occupancy_report_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own occupancy report logs" ON public.occupancy_report_logs;
CREATE POLICY "Users read own occupancy report logs"
  ON public.occupancy_report_logs FOR SELECT
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.submit_popularity_report(
  location_id_input UUID,
  day_of_week_input INTEGER,
  hour_input INTEGER,
  busyness_pct_input INTEGER
)
RETURNS public.popular_times
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id UUID := auth.uid();
  recent_visit_exists BOOLEAN := FALSE;
  location_restaurant_id UUID;
  recent_report_count INTEGER := 0;
  normalized_busyness SMALLINT := LEAST(GREATEST(ROUND(busyness_pct_input)::INTEGER, 0), 100);
  result_row public.popular_times;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to report live occupancy.';
  END IF;

  IF day_of_week_input < 0 OR day_of_week_input > 6 THEN
    RAISE EXCEPTION 'day_of_week must be between 0 and 6.';
  END IF;

  IF hour_input < 0 OR hour_input > 23 THEN
    RAISE EXCEPTION 'hour must be between 0 and 23.';
  END IF;

  SELECT restaurant_id
  INTO location_restaurant_id
  FROM public.locations
  WHERE id = location_id_input;

  IF location_restaurant_id IS NULL THEN
    RAISE EXCEPTION 'Location not found.';
  END IF;

  IF NOT public.is_app_admin(current_user_id) THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.user_visits
      WHERE user_id = current_user_id
        AND restaurant_id = location_restaurant_id
        AND visit_date >= now() - INTERVAL '90 days'
    )
    INTO recent_visit_exists;

    IF NOT recent_visit_exists THEN
      RAISE EXCEPTION 'A verified visit is required before reporting occupancy.';
    END IF;
  END IF;

  SELECT COUNT(*)
  INTO recent_report_count
  FROM public.occupancy_report_logs
  WHERE user_id = current_user_id
    AND created_at >= now() - INTERVAL '15 minutes';

  IF recent_report_count >= 4 THEN
    RAISE EXCEPTION 'Too many occupancy updates. Try again in a few minutes.';
  END IF;

  INSERT INTO public.occupancy_report_logs (
    user_id,
    location_id,
    day_of_week,
    hour,
    busyness_pct
  )
  VALUES (
    current_user_id,
    location_id_input,
    day_of_week_input,
    hour_input,
    normalized_busyness
  );

  INSERT INTO public.popular_times (
    location_id,
    day_of_week,
    hour,
    busyness_pct
  )
  VALUES (
    location_id_input,
    day_of_week_input,
    hour_input,
    normalized_busyness
  )
  ON CONFLICT (location_id, day_of_week, hour)
  DO UPDATE
  SET busyness_pct = LEAST(
    GREATEST(
      ROUND((public.popular_times.busyness_pct::NUMERIC * 0.65) + (EXCLUDED.busyness_pct::NUMERIC * 0.35))::INTEGER,
      0
    ),
    100
  )
  RETURNING *
  INTO result_row;

  RETURN result_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_popularity_report(UUID, INTEGER, INTEGER, INTEGER)
  TO authenticated;
