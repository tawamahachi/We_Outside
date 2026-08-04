-- ════════════════════════════════════════════════════════════════════════════
-- Venue self-serve, part 1: who is allowed to edit a venue.
--
-- Until now every menu/photo edit was admin-only (20260328013000), so keeping
-- menus current was founder work — and stale menus are what the AI plans from.
-- This adds the missing link: a venue owner claims their venue, an admin
-- approves the claim, and `owns_venue()` then unlocks the SAME policies admins
-- already use (see 20260804020000) rather than a parallel permission system.
--
-- Approval is manual on purpose. Automated proof of ownership (email domain,
-- OTP to the venue's listed number) is not worth building at pilot volume —
-- ponytail: revisit when the pending queue stops fitting on one screen.
--
-- NOT reused: `venue_subscriptions` (20260413000000) already links user ↔
-- restaurant, but it is the dormant paid-tier table (spot_partner/city_curator
-- CHECK, archived on legacy/paid-subscriptions). Ownership is not a billing
-- state; bending that table into one would resurrect the paywall by accident.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.venue_owners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  contact_name TEXT,
  contact_phone TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  moderated_at TIMESTAMPTZ,
  moderated_by UUID REFERENCES auth.users(id),
  UNIQUE (user_id, restaurant_id)
);

CREATE INDEX IF NOT EXISTS idx_venue_owners_status ON public.venue_owners(status);
CREATE INDEX IF NOT EXISTS idx_venue_owners_user ON public.venue_owners(user_id);

ALTER TABLE public.venue_owners ENABLE ROW LEVEL SECURITY;

-- Same shape as public.is_app_admin (20260328013000): STABLE + SECURITY DEFINER
-- so it can read venue_owners from inside a policy on another table without
-- that table's reader needing SELECT here.
CREATE OR REPLACE FUNCTION public.owns_venue(rid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.venue_owners
    WHERE restaurant_id = rid
      AND user_id = auth.uid()
      AND status = 'approved'
  );
$$;

REVOKE ALL ON FUNCTION public.owns_venue(UUID) FROM public;
GRANT EXECUTE ON FUNCTION public.owns_venue(UUID) TO authenticated, service_role;

CREATE POLICY "Admins manage venue owners"
  ON public.venue_owners FOR ALL
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

CREATE POLICY "Users read own venue claims"
  ON public.venue_owners FOR SELECT
  USING (auth.uid() = user_id);

-- The `status = 'pending'` in WITH CHECK is the whole security story here: a
-- claimant can file a claim but can never file an already-approved one. There
-- is deliberately no UPDATE policy for claimants — approval is admin-only.
CREATE POLICY "Users request venue claims"
  ON public.venue_owners FOR INSERT
  WITH CHECK (auth.uid() = user_id AND status = 'pending');

-- Coarse grants, RLS is the gate (same split as menu_items et al): admins run as
-- `authenticated` too, so they need UPDATE/DELETE at the grant level even though
-- only "Admins manage venue owners" ever satisfies the policy for them.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.venue_owners TO authenticated;
GRANT ALL ON public.venue_owners TO service_role;
