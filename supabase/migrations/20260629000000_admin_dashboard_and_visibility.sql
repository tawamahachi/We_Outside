-- ════════════════════════════════════════════════════════════════════════════
-- Admin dashboard + venue/branch visibility
--
-- Adds:
--   1. is_active flags on restaurants and locations (a single "Hidden" switch per
--      venue and per branch). Hidden rows are dropped from restaurant_list_view and
--      map_locations_view, which is the single source every consumer reads
--      (home feed, map, search, and ALL AI curation via getAllRestaurants()).
--      Admin screens read the base tables directly, so they still manage hidden rows.
--   2. An admin "cover" image: restaurant_list_view.image now prefers the latest
--      approved hero photo (admin-uploaded covers) over the primary branch thumbnail,
--      so a cover reaches the home/discover cards as well as the detail-page hero.
--   3. admin_dashboard_metrics() — one SECURITY DEFINER RPC (guarded by
--      is_app_admin(), mirroring admin_review_payment) returning a single jsonb blob
--      of revenue / subscriber / engagement / pending / catalog aggregates.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── 1. Visibility columns ───────────────────────────────────────────────────
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE locations   ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_restaurants_is_active ON restaurants (is_active);
CREATE INDEX IF NOT EXISTS idx_locations_is_active   ON locations (is_active);

-- ─── 2. restaurant_list_view (rebuilt from 20260415000000_restaurant_tags.sql) ─
-- CREATE OR REPLACE keeps the output columns identical (names/types/order); only
-- the internals change: primary-branch join now skips hidden branches, a cover
-- photo is joined in, `image` prefers the cover, and hidden venues are excluded.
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
  COALESCE(cover.image_url, pl.thumbnail) AS image,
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
  -- ── tag columns (appended, unchanged) ──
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

-- ─── 3. map_locations_view (rebuilt from 001_initial_schema.sql) ──────────────
-- Same 9 columns; only hidden venues and hidden branches are filtered out.
CREATE OR REPLACE VIEW map_locations_view AS
SELECT
  l.id,
  r.name AS restaurant_name,
  r.slug,
  l.title,
  l.latitude,
  l.longitude,
  l.category,
  l.review_rating,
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
  END AS price_level
FROM locations l
JOIN restaurants r ON r.id = l.restaurant_id
WHERE l.latitude IS NOT NULL
  AND l.longitude IS NOT NULL
  AND r.is_active
  AND COALESCE(l.is_active, true);

-- ─── 4. Admin dashboard metrics (admin-only, single jsonb payload) ────────────
CREATE OR REPLACE FUNCTION public.admin_dashboard_metrics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
  v_month  text := to_char(now(), 'YYYY-MM');
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  SELECT jsonb_build_object(
    'generated_at', now(),

    'revenue', jsonb_build_object(
      'approved_total', COALESCE((SELECT SUM(amount_usd) FROM payment_submissions
                                  WHERE status = 'approved'), 0),
      'approved_mtd',   COALESCE((SELECT SUM(amount_usd) FROM payment_submissions
                                  WHERE status = 'approved'
                                    AND to_char(COALESCE(reviewed_at, created_at), 'YYYY-MM') = v_month), 0),
      'approved_30d',   COALESCE((SELECT SUM(amount_usd) FROM payment_submissions
                                  WHERE status = 'approved'
                                    AND COALESCE(reviewed_at, created_at) > now() - interval '30 days'), 0),
      'pending_value',  COALESCE((SELECT SUM(amount_usd) FROM payment_submissions
                                  WHERE status = 'pending'), 0)
    ),

    'subscribers', jsonb_build_object(
      'total_users',  (SELECT COUNT(*) FROM (
                         SELECT user_id FROM user_subscriptions WHERE user_id IS NOT NULL
                         UNION
                         SELECT user_id FROM payment_submissions WHERE user_id IS NOT NULL
                       ) u),
      'active_paid',  (SELECT COUNT(*) FROM user_subscriptions
                       WHERE status IN ('active','trialing') AND tier <> 'explorer'),
      'by_tier',      (SELECT COALESCE(jsonb_object_agg(tier, c), '{}'::jsonb) FROM (
                         SELECT tier, COUNT(*) AS c FROM user_subscriptions
                         WHERE status IN ('active','trialing')
                         GROUP BY tier
                       ) t),
      'new_mtd',      (SELECT COUNT(*) FROM user_subscriptions
                       WHERE tier <> 'explorer'
                         AND to_char(started_at, 'YYYY-MM') = v_month),
      'cancelled_mtd',(SELECT COUNT(*) FROM user_subscriptions
                       WHERE status = 'cancelled'
                         AND cancelled_at IS NOT NULL
                         AND to_char(cancelled_at, 'YYYY-MM') = v_month)
    ),

    'engagement', jsonb_build_object(
      'ai_plans_mtd',      COALESCE((SELECT SUM(plan_count) FROM ai_plan_usage
                                     WHERE month_key LIKE v_month || '%'), 0),
      'saved_plans_total', (SELECT COUNT(*) FROM saved_plans),
      'completed_plans',   (SELECT COUNT(*) FROM saved_plans WHERE completed_at IS NOT NULL),
      'saved_plans_7d',    (SELECT COUNT(*) FROM saved_plans
                            WHERE created_at > now() - interval '7 days')
    ),

    'pending', jsonb_build_object(
      'payments', (SELECT COUNT(*) FROM payment_submissions WHERE status = 'pending'),
      'photos',   (SELECT COUNT(*) FROM restaurant_photos   WHERE status = 'pending')
    ),

    'catalog', jsonb_build_object(
      'venues',          (SELECT COUNT(*) FROM restaurants),
      'venues_hidden',   (SELECT COUNT(*) FROM restaurants WHERE NOT is_active),
      'venues_no_menu',  (SELECT COUNT(*) FROM restaurants r
                          WHERE NOT EXISTS (SELECT 1 FROM menu_items mi WHERE mi.restaurant_id = r.id)),
      'venues_no_coords',(SELECT COUNT(*) FROM restaurants r
                          WHERE NOT EXISTS (SELECT 1 FROM locations l
                                            WHERE l.restaurant_id = r.id
                                              AND l.latitude IS NOT NULL AND l.longitude IS NOT NULL)),
      'branches',        (SELECT COUNT(*) FROM locations),
      'menu_items',      (SELECT COUNT(*) FROM menu_items),
      'approved_photos', (SELECT COUNT(*) FROM restaurant_photos WHERE status = 'approved')
    ),

    'revenue_daily', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('day', day, 'amount', amount) ORDER BY day), '[]'::jsonb)
      FROM (
        SELECT to_char(date_trunc('day', COALESCE(reviewed_at, created_at)), 'YYYY-MM-DD') AS day,
               SUM(amount_usd) AS amount
        FROM payment_submissions
        WHERE status = 'approved'
          AND COALESCE(reviewed_at, created_at) > now() - interval '14 days'
        GROUP BY 1
      ) d
    ),

    'recent_payments', (
      SELECT COALESCE(jsonb_agg(row_to_json(p)), '[]'::jsonb)
      FROM (
        SELECT id, user_email, tier, amount_usd, status, created_at
        FROM payment_submissions
        ORDER BY created_at DESC
        LIMIT 6
      ) p
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_dashboard_metrics() TO authenticated, service_role;
