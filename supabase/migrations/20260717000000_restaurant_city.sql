-- Add a city to each venue so the admin can organise restaurants by city
-- (Harare / Bulawayo / Gweru / …). Defaults to 'Harare' — the app's home city
-- and the same default as user_public_profiles.city — so existing rows and the
-- planner keep working; admins re-assign the out-of-Harare venues.
alter table public.restaurants
  add column if not exists city text not null default 'Harare';

-- ponytail: no index — the admin loads all venues and filters in memory over a
-- small table. Add `create index on public.restaurants (city)` if/when a
-- user-facing `where city = ?` query starts hitting the DB.
