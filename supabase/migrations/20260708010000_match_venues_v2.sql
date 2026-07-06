-- ════════════════════════════════════════════════════════════════════════════
-- match_venues v2: hybrid search + full rows.
--
-- 1. Hard filters for price and location. Cosine similarity cannot enforce
--    numeric constraints ("under $10") or exact areas — embedding them in the
--    query text does nothing. max_price / filter_location are applied as SQL
--    WHERE clauses so the top-k results all satisfy them (better recall than
--    client-side post-filtering). NULL cost/location rows are kept (unknown ≠
--    over budget).
--
-- 2. Returns full restaurant_list_view rows so callers don't need a second
--    round trip to fetch venue details after matching.
--
-- 3. Default threshold aligned with the client (0.3). Note gte-small cosine
--    similarity runs high — this only trims clearly-degenerate matches.
-- ════════════════════════════════════════════════════════════════════════════

DROP FUNCTION IF EXISTS match_venues(vector, int, float);

CREATE FUNCTION match_venues(
  query_embedding vector(384),
  match_count     INT   DEFAULT 10,
  match_threshold FLOAT DEFAULT 0.3,
  max_price       FLOAT DEFAULT NULL,
  filter_location TEXT  DEFAULT NULL
)
RETURNS TABLE (
  restaurant_id   UUID,
  restaurant_name TEXT,
  slug            TEXT,
  location        TEXT,
  category        TEXT,
  image           TEXT,
  rating          FLOAT,
  cost_per_person FLOAT,
  price_level     TEXT,
  cuisines        TEXT[],
  vibes           TEXT[],
  activities      TEXT[],
  menu_item_count INT,
  similarity      FLOAT
)
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ve.restaurant_id,
    v.name::TEXT,
    v.slug::TEXT,
    v.location::TEXT,
    v.category::TEXT,
    v.image::TEXT,
    v.rating::FLOAT,
    v.cost_per_person::FLOAT,
    v.price_level::TEXT,
    v.cuisines::TEXT[],
    v.vibes::TEXT[],
    v.activities::TEXT[],
    v.menu_item_count::INT,
    (1 - (ve.embedding <=> query_embedding))::FLOAT AS similarity
  FROM venue_embeddings ve
  JOIN restaurant_list_view v ON v.id = ve.restaurant_id
  WHERE 1 - (ve.embedding <=> query_embedding) > match_threshold
    AND (max_price IS NULL OR v.cost_per_person IS NULL OR v.cost_per_person <= max_price)
    AND (filter_location IS NULL OR v.location ILIKE '%' || filter_location || '%')
  ORDER BY ve.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
