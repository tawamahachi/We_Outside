-- ════════════════════════════════════════════════════════════════════════════
-- Admin dashboard: redact the money for editors
-- Migration: 20260805020000_dashboard_metrics_role_redaction.sql
--
-- 20260805010000 split app_admins.role into admin / editor, but this RPC still
-- handed its whole payload to anyone with a portal account. app/admin/index.tsx
-- hid the revenue UI from editors; an editor calling the RPC by hand still saw
-- every figure. Now the server strips those keys.
--
-- Stripped for a non-full-admin caller:
--   revenue           — every approved/pending total, plus by_method / by_tier
--   revenue_daily     — the 30-day revenue series
--   recent_payments   — payer emails + amounts
--   subscribers.expiring_list / expiring_7d — renewal-risk emails
-- Everything an editor's dashboard actually renders (engagement, catalog,
-- top_venues, the AI/signup/saved-plan series, pending photo counts) is kept.
--
-- The guard stays is_app_admin(): editors are meant to see this dashboard, they
-- just don't get the money. IMPORTANT: the redaction block lives at the END of
-- the body, so the next migration that copies this function verbatim (the way
-- this one copies 20260721000000, which copied 20260718000000) carries it along.
-- Body is otherwise unchanged from 20260721000000_admin_dashboard_daily_ai_stats.sql.
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.admin_dashboard_metrics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result     jsonb;
  v_month      text := to_char(now(), 'YYYY-MM');
  v_prev_month text := to_char(now() - interval '1 month', 'YYYY-MM');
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
      'approved_prev_month', COALESCE((SELECT SUM(amount_usd) FROM payment_submissions
                                  WHERE status = 'approved'
                                    AND to_char(COALESCE(reviewed_at, created_at), 'YYYY-MM') = v_prev_month), 0),
      'approved_30d',   COALESCE((SELECT SUM(amount_usd) FROM payment_submissions
                                  WHERE status = 'approved'
                                    AND COALESCE(reviewed_at, created_at) > now() - interval '30 days'), 0),
      'pending_value',  COALESCE((SELECT SUM(amount_usd) FROM payment_submissions
                                  WHERE status = 'pending'), 0),
      'by_method', (SELECT COALESCE(jsonb_object_agg(payment_method, amount), '{}'::jsonb) FROM (
                      SELECT payment_method, SUM(amount_usd) AS amount
                      FROM payment_submissions WHERE status = 'approved'
                      GROUP BY payment_method
                    ) m),
      'by_tier',   (SELECT COALESCE(jsonb_object_agg(tier, amount), '{}'::jsonb) FROM (
                      SELECT tier, SUM(amount_usd) AS amount
                      FROM payment_submissions WHERE status = 'approved'
                      GROUP BY tier
                    ) t)
    ),

    'subscribers', jsonb_build_object(
      'total_users',  (SELECT COUNT(*) FROM (
                         SELECT user_id FROM user_subscriptions WHERE user_id IS NOT NULL
                         UNION
                         SELECT user_id FROM payment_submissions WHERE user_id IS NOT NULL
                       ) u),
      'users_total',  (SELECT COUNT(*) FROM auth.users),
      'ever_paid',    (SELECT COUNT(DISTINCT user_id) FROM payment_submissions
                       WHERE status = 'approved' AND user_id IS NOT NULL),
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
                         AND to_char(cancelled_at, 'YYYY-MM') = v_month),
      'expiring_7d',  (SELECT COUNT(*) FROM user_subscriptions
                       WHERE status IN ('active','trialing') AND tier <> 'explorer'
                         AND current_period_end IS NOT NULL
                         AND current_period_end BETWEEN now() AND now() + interval '7 days'),
      'expiring_list',(SELECT COALESCE(jsonb_agg(row_to_json(e)), '[]'::jsonb) FROM (
                         SELECT au.email, us.tier, to_char(us.current_period_end, 'YYYY-MM-DD') AS ends_on
                         FROM user_subscriptions us
                         LEFT JOIN auth.users au ON au.id = us.user_id
                         WHERE us.status IN ('active','trialing') AND us.tier <> 'explorer'
                           AND us.current_period_end IS NOT NULL
                           AND us.current_period_end BETWEEN now() AND now() + interval '7 days'
                         ORDER BY us.current_period_end ASC
                         LIMIT 8
                       ) e),
      'signups_daily',(SELECT COALESCE(jsonb_agg(jsonb_build_object('day', day, 'count', c) ORDER BY day), '[]'::jsonb)
                       FROM (
                         SELECT to_char(gs.day, 'YYYY-MM-DD') AS day,
                                COALESCE(u.c, 0) AS c
                         FROM generate_series(date_trunc('day', now()) - interval '13 days',
                                              date_trunc('day', now()), interval '1 day') AS gs(day)
                         LEFT JOIN (
                           SELECT date_trunc('day', created_at) AS day, COUNT(*) AS c
                           FROM auth.users
                           WHERE created_at > now() - interval '14 days'
                           GROUP BY 1
                         ) u ON u.day = gs.day
                       ) s)
    ),

    'engagement', jsonb_build_object(
      'ai_plans_mtd',      COALESCE((SELECT SUM(plan_count) FROM ai_plan_usage
                                     WHERE month_key LIKE v_month || '%'), 0),
      'saved_plans_total', (SELECT COUNT(*) FROM saved_plans),
      'completed_plans',   (SELECT COUNT(*) FROM saved_plans WHERE completed_at IS NOT NULL),
      'saved_plans_7d',    (SELECT COUNT(*) FROM saved_plans
                            WHERE created_at > now() - interval '7 days'),
      'reviews_total',     (SELECT COUNT(*) FROM user_reviews),
      'avg_rating',        (SELECT ROUND(AVG(rating)::numeric, 2) FROM user_reviews),
      'saved_spots_total', (SELECT COUNT(*) FROM user_saved_spots)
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

    'top_venues', (
      SELECT COALESCE(jsonb_agg(row_to_json(v)), '[]'::jsonb) FROM (
        SELECT r.name,
               COALESCE(s.saves, 0)     AS saves,
               COALESCE(rv.reviews, 0)  AS reviews,
               rv.avg_rating            AS avg_rating
        FROM restaurants r
        LEFT JOIN (SELECT restaurant_id, COUNT(*) AS saves
                   FROM user_saved_spots GROUP BY 1) s ON s.restaurant_id = r.id
        LEFT JOIN (SELECT restaurant_id, COUNT(*) AS reviews,
                          ROUND(AVG(rating)::numeric, 1) AS avg_rating
                   FROM user_reviews GROUP BY 1) rv ON rv.restaurant_id = r.id
        WHERE r.is_active
          AND (COALESCE(s.saves, 0) + COALESCE(rv.reviews, 0)) > 0
        ORDER BY (COALESCE(s.saves, 0) + COALESCE(rv.reviews, 0)) DESC, r.name
        LIMIT 6
      ) v
    ),

    'revenue_daily', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('day', day, 'amount', amount) ORDER BY day), '[]'::jsonb)
      FROM (
        SELECT to_char(gs.day, 'YYYY-MM-DD') AS day,
               COALESCE(p.amount, 0) AS amount
        FROM generate_series(date_trunc('day', now()) - interval '29 days',
                             date_trunc('day', now()), interval '1 day') AS gs(day)
        LEFT JOIN (
          SELECT date_trunc('day', COALESCE(reviewed_at, created_at)) AS day,
                 SUM(amount_usd) AS amount
          FROM payment_submissions
          WHERE status = 'approved'
            AND COALESCE(reviewed_at, created_at) > now() - interval '30 days'
          GROUP BY 1
        ) p ON p.day = gs.day
      ) d
    ),

    -- AI itineraries + concierge starts per day (Harare-local buckets).
    'ai_generations_daily', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('day', day, 'count', c) ORDER BY day), '[]'::jsonb)
      FROM (
        SELECT to_char(gs.day, 'YYYY-MM-DD') AS day, COALESCE(a.c, 0) AS c
        FROM generate_series((now() AT TIME ZONE 'Africa/Harare')::date - 13,
                             (now() AT TIME ZONE 'Africa/Harare')::date, interval '1 day') AS gs(day)
        LEFT JOIN (
          SELECT month_key AS day, SUM(plan_count) AS c
          FROM ai_plan_usage WHERE month_key ~ '^\d{4}-\d{2}-\d{2}$'
          GROUP BY month_key
        ) a ON a.day = to_char(gs.day, 'YYYY-MM-DD')
      ) s
    ),

    -- Distinct users who generated at least once per day (DAU proxy).
    'active_users_daily', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('day', day, 'count', c) ORDER BY day), '[]'::jsonb)
      FROM (
        SELECT to_char(gs.day, 'YYYY-MM-DD') AS day, COALESCE(a.c, 0) AS c
        FROM generate_series((now() AT TIME ZONE 'Africa/Harare')::date - 13,
                             (now() AT TIME ZONE 'Africa/Harare')::date, interval '1 day') AS gs(day)
        LEFT JOIN (
          SELECT month_key AS day, COUNT(DISTINCT user_id) AS c
          FROM ai_plan_usage WHERE month_key ~ '^\d{4}-\d{2}-\d{2}$'
          GROUP BY month_key
        ) a ON a.day = to_char(gs.day, 'YYYY-MM-DD')
      ) s
    ),

    -- Saved itineraries created per day (UTC, mirrors signups_daily).
    'saved_plans_daily', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('day', day, 'count', c) ORDER BY day), '[]'::jsonb)
      FROM (
        SELECT to_char(gs.day, 'YYYY-MM-DD') AS day, COALESCE(sp.c, 0) AS c
        FROM generate_series(date_trunc('day', now()) - interval '13 days',
                             date_trunc('day', now()), interval '1 day') AS gs(day)
        LEFT JOIN (
          SELECT date_trunc('day', created_at) AS day, COUNT(*) AS c
          FROM saved_plans WHERE created_at > now() - interval '14 days'
          GROUP BY 1
        ) sp ON sp.day = gs.day
      ) s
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

  -- ── Role redaction (20260805020000) ───────────────────────────────────────
  -- Editors keep the operational dashboard; the money and payer identities are
  -- for full admins only. Deleting the keys (rather than zeroing them) keeps an
  -- editor's payload honest about what it isn't showing.
  IF NOT public.is_full_admin() THEN
    v_result := (v_result - 'revenue' - 'revenue_daily' - 'recent_payments')
                  #- '{subscribers,expiring_list}'
                  #- '{subscribers,expiring_7d}';
  END IF;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_dashboard_metrics() TO authenticated, service_role;
