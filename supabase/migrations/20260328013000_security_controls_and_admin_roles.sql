CREATE TABLE IF NOT EXISTS public.app_admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'editor')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.app_admins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read their own role"
  ON public.app_admins FOR SELECT
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.is_app_admin(check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_admins
    WHERE user_id = COALESCE(check_user_id, auth.uid())
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_app_admin(UUID) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Auth manage restaurants" ON public.restaurants;
DROP POLICY IF EXISTS "Auth manage locations" ON public.locations;
DROP POLICY IF EXISTS "Auth manage open_hours" ON public.open_hours;
DROP POLICY IF EXISTS "Auth manage popular_times" ON public.popular_times;
DROP POLICY IF EXISTS "Auth manage menu_cats" ON public.menu_categories;
DROP POLICY IF EXISTS "Auth manage menu_items" ON public.menu_items;
DROP POLICY IF EXISTS "Auth manage reviews" ON public.reviews;
DROP POLICY IF EXISTS "Auth manage submissions" ON public.submissions;

CREATE POLICY "Admins manage restaurants"
  ON public.restaurants FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

CREATE POLICY "Admins manage locations"
  ON public.locations FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

CREATE POLICY "Admins manage open_hours"
  ON public.open_hours FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

CREATE POLICY "Admins manage popular_times"
  ON public.popular_times FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

CREATE POLICY "Admins manage menu categories"
  ON public.menu_categories FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

CREATE POLICY "Admins manage menu items"
  ON public.menu_items FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

CREATE POLICY "Admins manage reviews"
  ON public.reviews FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

CREATE POLICY "Admins manage submissions"
  ON public.submissions FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

DROP POLICY IF EXISTS "Users update own pending photos" ON public.restaurant_photos;
DROP POLICY IF EXISTS "Users delete own photos" ON public.restaurant_photos;

CREATE POLICY "Owners or admins update restaurant photos"
  ON public.restaurant_photos FOR UPDATE
  USING (auth.uid() = user_id OR public.is_app_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_app_admin());

CREATE POLICY "Owners or admins delete restaurant photos"
  ON public.restaurant_photos FOR DELETE
  USING (auth.uid() = user_id OR public.is_app_admin());

DROP POLICY IF EXISTS "Authenticated update restaurant photo objects" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated delete restaurant photo objects" ON storage.objects;

CREATE POLICY "Owners or admins update restaurant photo objects"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'restaurant-photos'
    AND (
      owner = auth.uid()
      OR public.is_app_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'restaurant-photos'
    AND (
      owner = auth.uid()
      OR public.is_app_admin()
    )
  );

CREATE POLICY "Owners or admins delete restaurant photo objects"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'restaurant-photos'
    AND (
      owner = auth.uid()
      OR public.is_app_admin()
    )
  );

CREATE TABLE IF NOT EXISTS public.ai_rate_limits (
  subject_key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  last_request_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (subject_key, window_start)
);

CREATE INDEX IF NOT EXISTS idx_ai_rate_limits_window_start
  ON public.ai_rate_limits(window_start DESC);

ALTER TABLE public.ai_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own rate limits"
  ON public.ai_rate_limits FOR SELECT
  USING (subject_key = auth.uid()::text);

CREATE OR REPLACE FUNCTION public.check_and_increment_ai_rate_limit(
  subject_key_input TEXT,
  max_requests INTEGER DEFAULT 5,
  window_seconds INTEGER DEFAULT 60
)
RETURNS TABLE (
  allowed BOOLEAN,
  request_count INTEGER,
  reset_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bucket_start TIMESTAMPTZ;
  current_count INTEGER;
BEGIN
  bucket_start := to_timestamp(
    floor(extract(epoch from now()) / GREATEST(window_seconds, 1)) * GREATEST(window_seconds, 1)
  );

  INSERT INTO public.ai_rate_limits (subject_key, window_start, request_count, last_request_at)
  VALUES (subject_key_input, bucket_start, 1, now())
  ON CONFLICT (subject_key, window_start)
  DO UPDATE SET
    request_count = public.ai_rate_limits.request_count + 1,
    last_request_at = now()
  RETURNING public.ai_rate_limits.request_count
  INTO current_count;

  RETURN QUERY
  SELECT
    current_count <= max_requests,
    current_count,
    bucket_start + make_interval(secs => GREATEST(window_seconds, 1));
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_and_increment_ai_rate_limit(TEXT, INTEGER, INTEGER)
  TO anon, authenticated, service_role;
