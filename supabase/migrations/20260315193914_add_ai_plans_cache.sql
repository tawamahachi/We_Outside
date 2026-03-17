-- Create the ai_plans_cache table to store generated Deepseek responses
CREATE TABLE IF NOT EXISTS public.ai_plans_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key text NOT NULL UNIQUE,
  action text NOT NULL,
  response_data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Note: We do not need RLS on this table because it is only accessed securely 
-- via the Edge Function using the service role key or anon key (for reads).
-- But just in case we query it from the client directly later, we can enable RLS:
ALTER TABLE public.ai_plans_cache ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read the cache
CREATE POLICY "Allow public read access to ai_plans_cache"
  ON public.ai_plans_cache FOR SELECT
  USING (true);

-- Allow insertions (the edge function will bypass RLS typically anyway, 
-- but if using anon key, we'd need this)
CREATE POLICY "Allow anon insert access to ai_plans_cache"
  ON public.ai_plans_cache FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Allow anon update access to ai_plans_cache"
  ON public.ai_plans_cache FOR UPDATE
  WITH CHECK (true);

-- Index for fast cache lookups
CREATE INDEX IF NOT EXISTS idx_ai_plans_cache_key ON public.ai_plans_cache (cache_key);
