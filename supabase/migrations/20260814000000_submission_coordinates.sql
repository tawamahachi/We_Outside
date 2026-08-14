-- ════════════════════════════════════════════════════════════════════════════
-- Coordinates on user-submitted venues.
--
-- app/(tabs)/add-location.tsx now offers address suggestions as you type
-- (components/AddressField.tsx), and every suggestion arrives with a lat/lng
-- from the geocoder. Without these columns that was thrown away and whoever
-- approves the submission had to re-find the place on a map by hand.
--
-- Nullable on purpose: the address can still be typed freehand without ever
-- touching a suggestion, and a submission with no pin is better than none.
-- NUMERIC(10, 7) matches restaurants/locations in 001_initial_schema.sql.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.submissions
  ADD COLUMN IF NOT EXISTS latitude  NUMERIC(10, 7),
  ADD COLUMN IF NOT EXISTS longitude NUMERIC(10, 7);
