-- Harden bootstrap_first_admin().
--
-- BUG THIS FIXES: the previous version promoted ANY authenticated caller to
-- admin whenever public.app_admins was empty, and app/admin/_layout.tsx calls it
-- for every signed-in visitor. If the admins table ever emptied (or on a fresh
-- environment) the first person to open /admin silently became a full admin —
-- an open privilege-escalation path.
--
-- FIX: only the designated owner email may seed the very first admin. Everyone
-- else gets FALSE. Change `owner_email` below if your admin account differs.

CREATE OR REPLACE FUNCTION public.bootstrap_first_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id UUID := auth.uid();
  current_email   TEXT := lower(coalesce(auth.jwt() ->> 'email', ''));
  owner_email     TEXT := 'tawandamhch@gmail.com';  -- ← set to your admin email
  admin_count     INTEGER := 0;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in required.';
  END IF;

  -- Already an admin? Idempotent success.
  IF public.is_app_admin(current_user_id) THEN
    RETURN TRUE;
  END IF;

  -- Only the designated owner may self-bootstrap the first admin.
  IF current_email <> owner_email THEN
    RETURN FALSE;
  END IF;

  SELECT COUNT(*) INTO admin_count FROM public.app_admins;

  IF admin_count = 0 THEN
    INSERT INTO public.app_admins (user_id, role)
    VALUES (current_user_id, 'admin')
    ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.bootstrap_first_admin() TO authenticated, service_role;
