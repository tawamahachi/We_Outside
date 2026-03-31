CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.random_share_token()
RETURNS text
LANGUAGE sql
AS $$
  SELECT encode(extensions.gen_random_bytes(9), 'hex');
$$;

CREATE TABLE IF NOT EXISTS public.saved_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  budget NUMERIC(8, 2) NOT NULL DEFAULT 0,
  vibe TEXT,
  location TEXT,
  transport TEXT,
  people SMALLINT NOT NULL DEFAULT 2,
  stops SMALLINT NOT NULL DEFAULT 2,
  cuisine TEXT,
  total_estimated_spend NUMERIC(8, 2) NOT NULL DEFAULT 0,
  share_token TEXT NOT NULL UNIQUE DEFAULT public.random_share_token(),
  plan_data JSONB NOT NULL,
  input_params JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saved_plans_user_id ON public.saved_plans(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_plans_completed_at ON public.saved_plans(completed_at);
CREATE INDEX IF NOT EXISTS idx_saved_plans_share_token ON public.saved_plans(share_token);

CREATE TABLE IF NOT EXISTS public.plan_polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  question TEXT NOT NULL DEFAULT 'Which move are we doing?',
  share_token TEXT NOT NULL UNIQUE DEFAULT public.random_share_token(),
  options JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_plan_polls_creator_id ON public.plan_polls(creator_id);
CREATE INDEX IF NOT EXISTS idx_plan_polls_share_token ON public.plan_polls(share_token);

CREATE TABLE IF NOT EXISTS public.plan_poll_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES public.plan_polls(id) ON DELETE CASCADE,
  option_index SMALLINT NOT NULL CHECK (option_index BETWEEN 0 AND 9),
  voter_name TEXT,
  voter_token TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (poll_id, voter_token)
);

CREATE INDEX IF NOT EXISTS idx_plan_poll_votes_poll_id ON public.plan_poll_votes(poll_id);

CREATE TABLE IF NOT EXISTS public.restaurant_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  caption TEXT,
  kind TEXT NOT NULL DEFAULT 'ambiance' CHECK (kind IN ('ambiance', 'dish', 'hero')),
  menu_item_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  moderated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_restaurant_photos_restaurant_id ON public.restaurant_photos(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_photos_status ON public.restaurant_photos(status);
CREATE INDEX IF NOT EXISTS idx_restaurant_photos_user_id ON public.restaurant_photos(user_id);

ALTER TABLE public.saved_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_photos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own saved plans"
  ON public.saved_plans FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own saved plans"
  ON public.saved_plans FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own saved plans"
  ON public.saved_plans FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own saved plans"
  ON public.saved_plans FOR DELETE
  USING (auth.uid() = user_id);

CREATE POLICY "Users read own polls"
  ON public.plan_polls FOR SELECT
  USING (auth.uid() = creator_id);

CREATE POLICY "Users insert own polls"
  ON public.plan_polls FOR INSERT
  WITH CHECK (auth.uid() = creator_id);

CREATE POLICY "Users update own polls"
  ON public.plan_polls FOR UPDATE
  USING (auth.uid() = creator_id)
  WITH CHECK (auth.uid() = creator_id);

CREATE POLICY "Users delete own polls"
  ON public.plan_polls FOR DELETE
  USING (auth.uid() = creator_id);

CREATE POLICY "Public read poll votes"
  ON public.plan_poll_votes FOR SELECT
  USING (true);

CREATE POLICY "Public cast poll votes"
  ON public.plan_poll_votes FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Public update poll votes"
  ON public.plan_poll_votes FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Public read approved photos"
  ON public.restaurant_photos FOR SELECT
  USING (status = 'approved' OR auth.uid() = user_id);

CREATE POLICY "Users upload own photos"
  ON public.restaurant_photos FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own pending photos"
  ON public.restaurant_photos FOR UPDATE
  USING (auth.uid() = user_id OR auth.role() = 'authenticated')
  WITH CHECK (auth.uid() = user_id OR auth.role() = 'authenticated');

CREATE POLICY "Users delete own photos"
  ON public.restaurant_photos FOR DELETE
  USING (auth.uid() = user_id OR auth.role() = 'authenticated');

CREATE OR REPLACE FUNCTION public.get_shared_plan(share_token_input text)
RETURNS SETOF public.saved_plans
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT *
  FROM public.saved_plans
  WHERE share_token = share_token_input
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_plan(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_shared_poll(share_token_input text)
RETURNS SETOF public.plan_polls
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT *
  FROM public.plan_polls
  WHERE share_token = share_token_input
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_poll(text) TO anon, authenticated;

CREATE TRIGGER trg_saved_plans_updated
  BEFORE UPDATE ON public.saved_plans
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER trg_plan_polls_updated
  BEFORE UPDATE ON public.plan_polls
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-photos', 'restaurant-photos', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read restaurant photo objects"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'restaurant-photos');

CREATE POLICY "Authenticated upload restaurant photo objects"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'restaurant-photos' AND auth.role() = 'authenticated');

CREATE POLICY "Authenticated update restaurant photo objects"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'restaurant-photos' AND auth.role() = 'authenticated')
  WITH CHECK (bucket_id = 'restaurant-photos' AND auth.role() = 'authenticated');

CREATE POLICY "Authenticated delete restaurant photo objects"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'restaurant-photos' AND auth.role() = 'authenticated');
