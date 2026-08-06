-- ════════════════════════════════════════════════════════════════════════════
-- Blank covers: restaurant_list_view served restaurant_photos.image_url verbatim,
-- so any row written by a client that still built a /render/image/ transform URL
-- (image transforms are NOT enabled on this plan → 403 FeatureNotEnabled → a
-- silently blank <Image>) showed as no cover at all. Two rows from 2026-07-19.
--
-- 1. Backfill the stored bad URLs to plain public object URLs.
-- 2. Normalise in the view too, so a stale deployed client writing a render URL
--    can never blank a cover again.
-- ponytail: string rewrite instead of rebuilding the URL from storage_path —
-- no project host to hardcode, and it fixes rows written by any client version.
-- ════════════════════════════════════════════════════════════════════════════

UPDATE public.restaurant_photos
SET image_url = replace(split_part(image_url, '?', 1),
                        '/render/image/public/', '/object/public/')
WHERE image_url LIKE '%/render/image/public/%';

-- Same columns/types/order as 20260629000000; only the `image` expression changes.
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
  COALESCE(
    replace(split_part(cover.image_url, '?', 1),
            '/render/image/public/', '/object/public/'),
    pl.thumbnail
  ) AS image,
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
  r.cuisines,
  r.country,
  r.activities,
  r.vibes
FROM restaurants r
LEFT JOIN LATERAL (
  SELECT * FROM locations l
  WHERE l.restaurant_id = r.id AND COALESCE(l.is_active, true)
  ORDER BY l.review_count DESC NULLS LAST, l.created_at ASC
  LIMIT 1
) pl ON true
LEFT JOIN LATERAL (
  SELECT rp.image_url
  FROM restaurant_photos rp
  WHERE rp.restaurant_id = r.id
    AND rp.status = 'approved'
    AND rp.kind = 'hero'
  ORDER BY rp.created_at DESC
  LIMIT 1
) cover ON true
WHERE r.is_active
ORDER BY r.name;
