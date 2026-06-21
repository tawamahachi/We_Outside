-- ════════════════════════════════════════════════════════════════════════════
-- Restaurant tags: structured, queryable cuisine / country / activity / vibe.
--
-- Until this migration these were derived at runtime (deriveVibes) or only
-- implicit in names/menus, so the AI planner could not reliably match by
-- cuisine/country/activity. These columns make matching a simple array overlap
-- (&&) query and let admins hand-correct tags. Populate them with
-- scripts/backfill-restaurant-tags.ts (classifier shared with the runtime
-- fallback in lib/venue-tags.ts).
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS cuisines   TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS country    TEXT,
  ADD COLUMN IF NOT EXISTS activities TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS vibes      TEXT[] NOT NULL DEFAULT '{}';

-- Array-overlap filtering (cuisines && '{indian}', activities && '{bowling}', …)
CREATE INDEX IF NOT EXISTS idx_restaurants_cuisines   ON restaurants USING GIN (cuisines);
CREATE INDEX IF NOT EXISTS idx_restaurants_activities ON restaurants USING GIN (activities);
CREATE INDEX IF NOT EXISTS idx_restaurants_vibes      ON restaurants USING GIN (vibes);
CREATE INDEX IF NOT EXISTS idx_restaurants_country    ON restaurants (country);

-- ─── Expose tags on the list view ────────────────────────────────────────────
-- CREATE OR REPLACE requires existing columns to keep their name/order/type;
-- the four new columns are appended at the END.
CREATE OR REPLACE VIEW restaurant_list_view AS
SELECT
  r.id,
  r.name,
  r.slug,
  r.description,
  r.price_range,
  pl.address        AS location,
  pl.category       AS category,
  pl.review_rating  AS rating,
  pl.review_count   AS review_count,
  pl.thumbnail      AS image,
  pl.latitude,
  pl.longitude,
  pl.about,
  COALESCE(
    (SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY mi.price)
     FROM menu_items mi WHERE mi.restaurant_id = r.id AND mi.price IS NOT NULL),
    15.0
  ) AS cost_per_person,
  CASE
    WHEN COALESCE(
      (SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY mi.price)
       FROM menu_items mi WHERE mi.restaurant_id = r.id AND mi.price IS NOT NULL),
      15.0
    ) <= 8 THEN '$'
    WHEN COALESCE(
      (SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY mi.price)
       FROM menu_items mi WHERE mi.restaurant_id = r.id AND mi.price IS NOT NULL),
      15.0
    ) <= 15 THEN '$$'
    ELSE '$$$'
  END AS price_level,
  COALESCE(pl.review_count, 0) > 100 AS trending,
  (SELECT count(*) FROM menu_items mi WHERE mi.restaurant_id = r.id) AS menu_item_count,
  r.created_at,
  r.updated_at,
  -- ── new tag columns (appended) ──
  r.cuisines,
  r.country,
  r.activities,
  r.vibes
FROM restaurants r
LEFT JOIN LATERAL (
  SELECT * FROM locations l
  WHERE l.restaurant_id = r.id
  ORDER BY l.review_count DESC NULLS LAST, l.created_at ASC
  LIMIT 1
) pl ON true
ORDER BY r.name;
