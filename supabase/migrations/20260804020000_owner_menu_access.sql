-- ════════════════════════════════════════════════════════════════════════════
-- Venue self-serve, part 3: let an approved owner edit their own menu.
--
-- Deliberately a REPLACEMENT of the two existing "Admins manage …" policies
-- under their EXACT existing names, not a pair of new "Owners manage …"
-- policies. 20260725000000_close_menu_anon_read_drift.sql carries a
-- `menu_expected` allowlist and DROPS any policy on menu_categories/menu_items
-- whose name is not in it — a new policy name would silently vanish the next
-- time that drift-check migration replays. Same names ⇒ replay-safe.
--
-- Scope of what an owner gains: menu rows for restaurants they own, nothing
-- else. restaurants/locations/open_hours stay admin-only (an owner cannot
-- rename, relocate, deactivate or delete their venue).
--
-- Free side effect: the existing needs_reembed trigger on menu_items fires on
-- owner edits too, so an owner's menu change is re-embedded by the hourly
-- embed-venues cron with no extra wiring.
-- ════════════════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "Admins manage menu categories" ON public.menu_categories;
DROP POLICY IF EXISTS "Admins manage menu items" ON public.menu_items;

CREATE POLICY "Admins manage menu categories"
  ON public.menu_categories FOR ALL
  USING (public.is_app_admin() OR public.owns_venue(restaurant_id))
  WITH CHECK (public.is_app_admin() OR public.owns_venue(restaurant_id));

CREATE POLICY "Admins manage menu items"
  ON public.menu_items FOR ALL
  USING (public.is_app_admin() OR public.owns_venue(restaurant_id))
  WITH CHECK (public.is_app_admin() OR public.owns_venue(restaurant_id));

-- Photos: the venue's owner should be able to clear a bad photo of their own
-- venue, not just the user who uploaded it. Mirrors the pair added in
-- 20260328013000, widened by one OR.
DROP POLICY IF EXISTS "Owners or admins update restaurant photos" ON public.restaurant_photos;
DROP POLICY IF EXISTS "Owners or admins delete restaurant photos" ON public.restaurant_photos;

CREATE POLICY "Owners or admins update restaurant photos"
  ON public.restaurant_photos FOR UPDATE
  USING (auth.uid() = user_id OR public.is_app_admin() OR public.owns_venue(restaurant_id))
  WITH CHECK (auth.uid() = user_id OR public.is_app_admin() OR public.owns_venue(restaurant_id));

CREATE POLICY "Owners or admins delete restaurant photos"
  ON public.restaurant_photos FOR DELETE
  USING (auth.uid() = user_id OR public.is_app_admin() OR public.owns_venue(restaurant_id));
