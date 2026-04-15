-- Bootstrap the first app admin so local/dev environments are not locked out
-- after the admin-only RLS policies were introduced.

CREATE OR REPLACE FUNCTION public.bootstrap_first_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id UUID := auth.uid();
  admin_count INTEGER := 0;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in required.';
  END IF;

  IF public.is_app_admin(current_user_id) THEN
    RETURN TRUE;
  END IF;

  SELECT COUNT(*) INTO admin_count
  FROM public.app_admins;

  IF admin_count = 0 THEN
    INSERT INTO public.app_admins (user_id, role)
    VALUES (current_user_id, 'admin')
    ON CONFLICT (user_id) DO UPDATE
      SET role = EXCLUDED.role;

    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.bootstrap_first_admin()
  TO authenticated, service_role;
