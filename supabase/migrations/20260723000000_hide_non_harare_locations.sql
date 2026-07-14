-- Hide all venues/branches outside Harare from the public app.
--
-- The menus.co.zw import (20260708) pulled in venues nationwide, but the app
-- is Harare-only today. `restaurants.city` (20260717000000_restaurant_city.sql)
-- can't express this alone: 15 chains (Chicken Inn, Pizza Inn, KFC, Nando's,
-- Steers, ...) have BOTH Harare and out-of-town branches under one restaurant
-- row, so filtering by city at the restaurant level would either hide their
-- real Harare branches or leak their Bulawayo/Gweru/Mutare/etc. ones onto the
-- map. This migration instead reuses the existing `is_active` visibility flag
-- (already respected everywhere: restaurant_list_view, map_locations_view,
-- and getRestaurantBySlug's direct locations query) at whichever grain is
-- correct per restaurant:
--   - restaurants.is_active = false  -- restaurant has NO Harare-area branch
--   - locations.is_active  = false   -- one far branch of an otherwise-Harare chain
-- Admin screens (app/admin/venues.tsx, locations.tsx) read the base tables
-- unfiltered, so every row here stays visible and reversible from the admin
-- panel if the app ever expands beyond Harare.
--
-- "Harare-area" = within 30km of the CBD (-17.8292, 31.0522). The real data
-- has a clean gap: every genuine Harare address geocodes under 20km; the
-- nearest other town (Norton) is 37km out, then Marondera at 65km+.
--
-- ── 1. Data fixes discovered while classifying venues by distance ──────────
-- Zimbabwe is entirely southern hemisphere, so a positive latitude is always
-- a sign-flip bug, not a real location. These three had "Harare"/a known
-- Harare landmark in their address and a plausible (~31°) longitude, so the
-- fix is a straight sign flip rather than a guess.
UPDATE public.locations SET latitude = -latitude
WHERE id IN (
  'fb24b85f-c2ae-40f9-bdc6-4eb98190d1ff', -- Eden Place, Guildford Drive, Harare
  '800372e0-e716-4277-95a0-e6d41fb0a1bc', -- Tiger's Milk Harare, Selousville Road
  '91bae4a3-a1c5-4d51-b303-35be4b13acdf'  -- Hotdog Factory, Joina City (Harare CBD)
);

-- Road House Cinema (Sam Levy's Village, Harare): longitude landed in the
-- `latitude` column and the real (unsigned) latitude landed in `website`.
UPDATE public.locations
SET latitude = -17.759514, longitude = 31.089366, website = NULL
WHERE id = '9086b3c2-ace4-4ebd-adf2-c75c719eee5e';

-- Nando's Showgrounds Drive Thru geocoded to Pietermaritzburg, South Africa --
-- a mismatch, not a real branch: "Showgrounds" is a Harare suburb name (see
-- the correctly-geocoded Chicken Inn/Pizza Inn Showground branches), and this
-- restaurant has no other location. Clear the bad coordinates rather than
-- invent correct ones; it falls back to its address text ("Harare") and stays
-- visible, just without a map pin.
UPDATE public.locations SET latitude = NULL, longitude = NULL
WHERE id = '2717504d-c9f4-4c2c-8291-ba2b5bf7565e';

-- "Bukhara" geocoded to the actual Bukhara region, Uzbekistan (a real place,
-- not a sign error) with no usable address -- left as-is and excluded below
-- for lack of any evidence it's a Harare venue. Needs a manual admin fix.

-- ── 2. Restaurants with no Harare-area branch at all ────────────────────────
UPDATE public.restaurants SET is_active = false
WHERE id IN (
  'a84015d7-6cb6-4b61-a3ba-12d60a26d57f', -- Verandah Café (Bulawayo)
  '6342355b-8839-4bf1-bb13-fbf3dcccb801', -- The Red Cafe (Bulawayo)
  '9597dee8-dec2-43d7-a2d8-ee4b333b8d06', -- Buffalo Bar (Victoria Falls)
  '09f5e2b4-3b69-4861-904f-3dbd106d54c2', -- Lookout Cafe (Victoria Falls)
  'c5b48e7f-cc8f-48ea-8e0e-57775f4f12d8', -- Banff Lodge (Bulawayo)
  '65cb1d44-aaea-4593-bef4-0db68491cdfa', -- MaKuwa-Kuwa Restaurant (Victoria Falls)
  '7df8e0ff-af00-4c6d-8840-085c85610c36', -- The Boma – Dinner & Drum Show (Victoria Falls)
  'fb8c79e3-0050-4abb-977c-5d383e40570f', -- The Boma Café (Victoria Falls)
  '9631c25c-d57b-4623-8af0-6d12608133f4', -- Haefelis (Bulawayo)
  '33f57b1c-9c6e-4bee-8b67-c15bbd3f5ea5', -- Colly's (Marondera)
  '2ad452ec-4049-4297-8564-b0e58e67c393', -- Delfa Take Away (Marondera)
  '83936d6b-d320-42d8-84a6-176b6c206e83', -- Hopefay Hotel Restaurant (Marondera)
  'ce1366c9-3c86-4ded-b4ee-5d965369662e', -- Kings Kraal (Bulawayo)
  'bf9c7c53-3e27-4dbb-ad24-dfda5e927e96', -- Bukhara (bad geocode, no usable address)
  'd10086e7-01f2-4890-97e2-23352e6f8331', -- CC Prime (Kwekwe)
  'cef952bb-b9f0-44ce-9d92-44faa476e23c', -- Kori Studio Cafe (Bulawayo)
  '08857cfa-7f23-44ce-85c8-93c89b773f35', -- Surrey Deli (Marondera)
  '923dc18e-3a5a-4ee6-b12f-760239359059', -- Froggy Farm (Juliasdale)
  'a3d982bc-6b30-4074-9089-9a7a19130c7f', -- Le Gomo Restaurant (Juliasdale/Nyanga)
  'd44c4655-f908-4c50-95d6-248c21a450dd', -- Rendezvous Bistro (Bulawayo)
  'c49db885-d111-437c-9085-4b89d29d05f1', -- Rooster's Pub and Grill (Bulawayo)
  '92d7a46d-c022-4c71-aed2-7e9849069190'  -- Great Zimbabwe Cafe and Curios Shop (Masvingo)
);

-- ── 3. Individual far branches of otherwise-Harare chains ──────────────────
-- The restaurant stays active (it has a real Harare branch); only these
-- specific out-of-town locations are hidden.
UPDATE public.locations SET is_active = false
WHERE id IN (
  'a7901439-3948-41ff-b86a-d0c7214cf100', -- The Three Monkeys Vic Falls
  'b2aa4f97-79d7-4ae2-a5ed-202ba11639a2', -- Cake Fairy Bulawayo
  '86136355-194f-4d99-9f87-3a7e56932bf8', -- Ekhaya - Donnington (Bulawayo)
  '322eef42-fcfa-40ac-ac43-1751ef3f3fd3', -- Ekhaya - CBD (Bulawayo)
  '7bc55480-a5e3-4daa-be38-79cb91c2cc64', -- Yummy Sushi Marondera
  'c0b17b0e-428d-42d3-a03a-5dda30711218', -- Chicken Inn Third Avenue (Bulawayo)
  'da0f68a3-c652-463b-8da3-ce7f5c21cb19', -- Chicken Inn Hillside (Bulawayo)
  'a1290bb5-cebc-4b2a-8fd6-7b45cb7f5a52', -- Chicken Inn Fife Street (Bulawayo)
  'e50c3ea2-645d-4601-ba09-628542adcbba', -- Chicken Inn 9th Avenue (Bulawayo)
  '8345ee3a-5bb6-45fc-af56-def5bfad64e2', -- Chicken Inn Victoria Falls
  'b2efe9ff-c24d-4c4e-9db3-a14e682cf755', -- Chicken Inn Gweru Clonsilla
  '1a2b5cf2-28f8-41f8-8a43-ab9c157d104a', -- Chicken Inn Gweru CBD
  '3b746cd7-a3f8-4f2b-b016-5b36d75cd6cf', -- Chicken Inn Marondera
  '0f38acf6-bb84-4ef4-9c46-c01fa96d4ad9', -- Chicken Inn Kwekwe
  'b0240f43-5edb-4ad0-920a-58dcf6753be1', -- Chicken Inn Masvingo
  '426ae10a-61ac-4374-af50-a786802078ef', -- Chicken Inn Mutare
  '547fc21c-2845-47d1-9d46-f8eb7d2820e7', -- Chicken Inn Chinhoyi
  'ab36e309-5431-47ea-8985-230ba520a458', -- Chicken Hut Bulawayo
  '37c3f994-89e4-40a9-8a3e-f2774da223a4', -- Chicken Hut Kwekwe
  '4fd8717d-9a5a-423d-96c3-f133ed56ecf1', -- Fairy Cafe Restaurant — Bulawayo
  'cfb3e27b-ade3-43c1-b5d7-7c27ff91c417', -- KFC Bradfield (Bulawayo)
  '24e14a31-72d9-4d41-bdda-cb360c5779f3', -- KFC Meikles (Bulawayo)
  '0a89eb8a-4e2d-4c51-9420-c82b0453d2ff', -- KFC Gweru
  'c4051c59-fd01-4a58-a895-684c8f3bed17', -- Mozambik Bulawayo
  'eec858d2-0654-4fb8-8a17-b79ea9043159', -- Pizza Inn Fort Street (Bulawayo)
  'ba8dc9bd-e639-499c-be0a-67728a5d8d3c', -- Pizza Inn Hillside (Bulawayo)
  'f485e667-1ff4-4c2c-91b7-ec032e376bcd', -- Pizza Inn Fife Street (Bulawayo)
  '76885e92-d827-4bac-84a2-ec2dca41a0d5', -- Pizza Inn Victoria Falls
  '0c6eadf9-5925-49ec-904d-c44d22c3f10e', -- Pizza Inn Gweru
  'f1553347-e28a-4e10-82bd-35ea540e2495', -- Pizza Inn Marondera
  '44fdce43-a9dd-4105-b8e2-b193e2e33f35', -- Pizza Inn Masvingo
  '89cb6b5c-d417-429d-84c2-2fa5c7f22034', -- Pizza Inn Mutare
  'fcef2c2a-61ba-4fa5-a54c-b84e08f7ca00', -- Nando's Jason Moyo (Bulawayo)
  '42f3b7a6-a987-4a37-b40d-6d6131cd099a', -- Nando's Victoria Falls
  'ba7e0fa9-17af-4512-9ae0-1a6d91637786', -- Nando's Kwekwe
  '383d2a4f-2d9f-47d7-a90d-d97c55252300', -- Nando's Mutare
  '045f44b7-043e-4874-b7ab-655244f414e8', -- RocoMamas Bulawayo
  'ea7ea32e-1bc2-4df0-9221-d6d09e5f5682', -- Buffalo Hills Spur Zimbabwe (Bulawayo)
  'a1bc299b-5d4b-40ac-abe1-eeb9f1d37fc2', -- Buffalo Hills Spur Steak Ranch (Bulawayo, dup)
  '7af794b0-6fa2-4e22-8ac6-febd68cfac65', -- Shangri-La Bulawayo
  '3c6899f4-2ea2-4ef3-aeac-1e73b3d3da76', -- Steers Arcade (Bulawayo)
  '0e83f5e5-16ca-449f-88a0-e7f2fd045305', -- Steers Gweru
  'cea09c4a-98a9-4f07-b5d6-bbb59cc485b0', -- Steers Kwekwe
  'd141f46f-02f3-404f-a0f2-3ff345f40a86', -- Steers Masvingo
  '70ca9145-7673-4879-8453-133de6b3977a', -- Steers Gwanda
  '699629e9-efa7-46e4-b341-b636568cf772', -- Steers Norton
  '055aa581-3dd1-494c-a312-3e2991e7ad13', -- The Bowery Cafe — Bulawayo
  '884fe072-4a43-4b16-b2dc-a8902720e53b', -- the smokehouse bulawayo
  'e0b59212-be17-426e-96ab-8980013e5ce1'  -- the smokehouse victoria falls
);
