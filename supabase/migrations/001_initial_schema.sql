-- ============================================================================
-- We Outside — Supabase Database Schema
-- Migration 001: Initial schema for restaurant data platform
-- ============================================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── RESTAURANTS ─────────────────────────────────────────────────────────────
-- One row per brand/concept (e.g. "KFC" is one restaurant, branches are locations)

CREATE TABLE restaurants (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT UNIQUE NOT NULL,
  slug        TEXT UNIQUE NOT NULL,
  description TEXT,
  price_range TEXT,          -- '$', '$$', '$$$'
  menu_raw    TEXT DEFAULT '',  -- verbatim docx text preserved for re-parsing
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_restaurants_slug ON restaurants (slug);

-- ─── LOCATIONS ───────────────────────────────────────────────────────────────
-- One row per physical branch / Google Maps listing

CREATE TABLE locations (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id    UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  title            TEXT,
  address          TEXT,
  latitude         NUMERIC(10, 7),
  longitude        NUMERIC(10, 7),
  category         TEXT,               -- "Restaurant", "Bar & grill", etc.
  phone            TEXT,
  website          TEXT,
  status           TEXT DEFAULT 'Open', -- "Open", "Temporarily closed"
  place_id         TEXT UNIQUE,         -- Google Place ID — primary dedup key
  google_cid       TEXT,
  google_maps_link TEXT,
  thumbnail        TEXT,
  timezone         TEXT DEFAULT 'Africa/Harare',
  review_count     INTEGER DEFAULT 0,
  review_rating    NUMERIC(2, 1),
  plus_code        TEXT,
  images           JSONB DEFAULT '[]',  -- [{title, url}]
  about            JSONB DEFAULT '[]',  -- feature groups: [{id, name, options}]
  owner            JSONB,               -- {id, name, link}
  complete_address JSONB,               -- {borough, street, city, postal_code, state, country}
  reservations     JSONB,
  order_online     JSONB,
  emails           TEXT,
  created_at       TIMESTAMPTZ DEFAULT now(),
  updated_at       TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_locations_restaurant ON locations (restaurant_id);
CREATE INDEX idx_locations_coords ON locations (latitude, longitude);
CREATE INDEX idx_locations_place_id ON locations (place_id);

-- ─── OPEN HOURS ──────────────────────────────────────────────────────────────
-- One row per location × day of week

CREATE TABLE open_hours (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id   UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  day_of_week   SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  -- 0=Monday, 1=Tuesday, ..., 6=Sunday
  time_ranges   TEXT[] DEFAULT '{}', -- e.g. {"11:00 AM–10:00 PM"}
  UNIQUE (location_id, day_of_week)
);

CREATE INDEX idx_open_hours_location ON open_hours (location_id);

-- ─── POPULAR TIMES ───────────────────────────────────────────────────────────
-- Busyness percentage per location × day × hour

CREATE TABLE popular_times (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id   UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  day_of_week   SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  hour          SMALLINT NOT NULL CHECK (hour BETWEEN 0 AND 23),
  busyness_pct  SMALLINT DEFAULT 0,
  UNIQUE (location_id, day_of_week, hour)
);

CREATE INDEX idx_popular_times_location ON popular_times (location_id);

-- ─── MENU CATEGORIES ─────────────────────────────────────────────────────────
-- One row per menu section (e.g. "Mains", "Cocktails")

CREATE TABLE menu_categories (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  sort_order     INTEGER DEFAULT 0,
  source         TEXT DEFAULT 'manual',  -- "docx", "munch", "menu3", "scan", "manual"
  UNIQUE (restaurant_id, name)
);

CREATE INDEX idx_menu_categories_restaurant ON menu_categories (restaurant_id);

-- ─── MENU ITEMS ──────────────────────────────────────────────────────────────
-- One row per dish/drink

CREATE TABLE menu_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id    UUID NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  restaurant_id  UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  price          NUMERIC(8, 2),          -- nullable when price unknown
  description    TEXT DEFAULT '',
  item_type      TEXT DEFAULT 'main',    -- "main", "drink", "dessert", "side", "starter"
  created_at     TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_menu_items_category ON menu_items (category_id);
CREATE INDEX idx_menu_items_restaurant ON menu_items (restaurant_id);
CREATE INDEX idx_menu_items_price ON menu_items (price);

-- ─── REVIEWS ─────────────────────────────────────────────────────────────────
-- User reviews sourced from Google

CREATE TABLE reviews (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id     UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  author_name     TEXT,
  rating          SMALLINT CHECK (rating BETWEEN 1 AND 5),
  description     TEXT,
  review_date     TEXT,            -- "2 months ago" style from Google
  profile_picture TEXT,
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_reviews_location ON reviews (location_id);

-- ─── SUBMISSIONS ─────────────────────────────────────────────────────────────
-- User-submitted restaurants (staging table, requires admin review)

CREATE TABLE submissions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  address       TEXT,
  category      TEXT,
  image_url     TEXT,
  source        TEXT DEFAULT 'form',     -- "form", "scan"
  menu_data     JSONB,                    -- extracted menu from scan (if applicable)
  status        TEXT DEFAULT 'pending',   -- "pending", "approved", "rejected"
  submitted_at  TIMESTAMPTZ DEFAULT now(),
  reviewed_at   TIMESTAMPTZ
);

CREATE INDEX idx_submissions_status ON submissions (status);

-- ─── UPDATED_AT TRIGGER ──────────────────────────────────────────────────────
-- Auto-update updated_at on row modification

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_restaurants_updated
  BEFORE UPDATE ON restaurants
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_locations_updated
  BEFORE UPDATE ON locations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── VIEWS ───────────────────────────────────────────────────────────────────
-- Pre-joined views matching app query patterns

-- 1. Restaurant list (home screen / discover)
CREATE OR REPLACE VIEW restaurant_list_view AS
SELECT
  r.id,
  r.name,
  r.slug,
  r.description,
  r.price_range,
  -- Primary location fields (first location by created_at)
  pl.address        AS location,
  pl.category       AS category,
  pl.review_rating  AS rating,
  pl.review_count   AS review_count,
  pl.thumbnail      AS image,
  pl.latitude,
  pl.longitude,
  pl.about,
  -- Cost per person: median of menu item prices (IQR middle 50%)
  COALESCE(
    (SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY mi.price)
     FROM menu_items mi WHERE mi.restaurant_id = r.id AND mi.price IS NOT NULL),
    15.0
  ) AS cost_per_person,
  -- Price level derived from cost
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
  -- Trending flag
  COALESCE(pl.review_count, 0) > 100 AS trending,
  -- Menu item count (for data completeness indicator)
  (SELECT count(*) FROM menu_items mi WHERE mi.restaurant_id = r.id) AS menu_item_count,
  r.created_at,
  r.updated_at
FROM restaurants r
LEFT JOIN LATERAL (
  SELECT * FROM locations l
  WHERE l.restaurant_id = r.id
  ORDER BY l.review_count DESC NULLS LAST, l.created_at ASC
  LIMIT 1
) pl ON true
ORDER BY r.name;

-- 2. Map locations (all branches with coordinates)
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
WHERE l.latitude IS NOT NULL AND l.longitude IS NOT NULL;

-- ─── ROW LEVEL SECURITY ──────────────────────────────────────────────────────

ALTER TABLE restaurants      ENABLE ROW LEVEL SECURITY;
ALTER TABLE locations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE open_hours       ENABLE ROW LEVEL SECURITY;
ALTER TABLE popular_times    ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_categories  ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items       ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews          ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions      ENABLE ROW LEVEL SECURITY;

-- Public read access for all content tables
CREATE POLICY "Public read restaurants"   ON restaurants      FOR SELECT USING (true);
CREATE POLICY "Public read locations"     ON locations        FOR SELECT USING (true);
CREATE POLICY "Public read open_hours"    ON open_hours       FOR SELECT USING (true);
CREATE POLICY "Public read popular_times" ON popular_times    FOR SELECT USING (true);
CREATE POLICY "Public read menu_cats"     ON menu_categories  FOR SELECT USING (true);
CREATE POLICY "Public read menu_items"    ON menu_items       FOR SELECT USING (true);
CREATE POLICY "Public read reviews"       ON reviews          FOR SELECT USING (true);

-- Anyone can submit (but not read others' submissions)
CREATE POLICY "Public insert submissions" ON submissions FOR INSERT WITH CHECK (true);

-- Authenticated users can manage data (for ETL / admin)
CREATE POLICY "Auth manage restaurants"   ON restaurants      FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Auth manage locations"     ON locations        FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Auth manage open_hours"    ON open_hours       FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Auth manage popular_times" ON popular_times    FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Auth manage menu_cats"     ON menu_categories  FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Auth manage menu_items"    ON menu_items       FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Auth manage reviews"       ON reviews          FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Auth manage submissions"   ON submissions      FOR ALL USING (auth.role() = 'authenticated');
