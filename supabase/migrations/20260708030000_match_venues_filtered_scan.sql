-- ════════════════════════════════════════════════════════════════════════════
-- Fix: match_venues returned 0 rows when hard filters (max_price /
-- filter_location) were combined with the HNSW index. The approximate scan
-- yields only hnsw.ef_search (default 40) nearest candidates BEFORE the WHERE
-- clause runs — if none of those candidates satisfy the filter, the result is
-- empty even though matching venues exist (verified: 3 embedded Avondale
-- venues, filter_location='Avondale' → 0 rows).
--
-- When filters are present, raise ef_search for the statement so the scan
-- covers the whole (small) catalog before filtering.
-- ponytail: ef_search=1000 is exact search at current scale (~180 venues) and
-- fine to ~10k; switch to hnsw.iterative_scan if the catalog outgrows that.
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION match_venues(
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
  IF max_price IS NOT NULL OR filter_location IS NOT NULL THEN
    -- Transaction-local: widen the HNSW candidate set so post-filtering
    -- can't silently empty the result.
    PERFORM set_config('hnsw.ef_search', '1000', true);
  END IF;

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
