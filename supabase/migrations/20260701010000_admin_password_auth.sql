-- Portal admin auth: email/username + password, invite-only.
--
-- Retires the in-app admin bootstrap in favor of manual provisioning for the
-- first admin, and adds the identity + RPCs the portal's password sign-in and
-- Team screen need. is_app_admin() itself is unchanged — every existing RLS
-- policy that depends on it keeps working as-is.

alter table public.app_admins
  add column username text unique check (username is null or username ~ '^[a-z0-9_.]{3,32}$'),
  add column must_set_password boolean not null default false,
  add column invited_by uuid references auth.users(id) on delete set null,
  add column invited_at timestamptz;

-- Retire the in-app bootstrap path (20260414010000_admin_bootstrap.sql,
-- narrowed to a single owner email by 20260628020000_restrict_admin_bootstrap.sql).
-- The first admin is now provisioned by hand, once, outside the app:
--
-- OPERATOR SETUP (run once in the Supabase SQL editor):
--   1. Get the target user's id — either an existing auth.users row (from a
--      prior consumer sign-in) or create one via Dashboard -> Authentication ->
--      Users -> Add User, setting a password there.
--   2. insert into public.app_admins (user_id, role, username, must_set_password)
--      values ('<auth.users.id>', 'admin', 'owner', false)
--      on conflict (user_id) do update set role = excluded.role;
drop function if exists public.bootstrap_first_admin();

-- Resolves a portal login identifier (email or username) to the admin's auth
-- email, so the client can call signInWithPassword with a real email either
-- way. Returns NULL on no match rather than erroring, so "unknown identifier"
-- and "wrong password" are indistinguishable to the caller. Callable pre-session
-- (anon) since the portal login form has no session yet.
create or replace function public.lookup_admin_email_by_identifier(p_identifier text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_identifier text := lower(trim(coalesce(p_identifier, '')));
  v_email text;
begin
  if v_identifier = '' then
    return null;
  end if;

  if v_identifier like '%@%' then
    select au.email into v_email
    from public.app_admins aa
    join auth.users au on au.id = aa.user_id
    where lower(au.email) = v_identifier
    limit 1;
  else
    select au.email into v_email
    from public.app_admins aa
    join auth.users au on au.id = aa.user_id
    where aa.username = v_identifier
    limit 1;
  end if;

  return v_email;
end;
$$;

grant execute on function public.lookup_admin_email_by_identifier(text)
  to anon, authenticated, service_role;

-- Powers the Team screen's roster. app_admins' only existing RLS policy is
-- "read your own row" (20260328013000), so admins need a SECURITY DEFINER path
-- to see the rest of the roster — same bypass-RLS convention is_app_admin()
-- itself already relies on.
create or replace function public.list_app_admins()
returns table (
  user_id uuid,
  email text,
  username text,
  role text,
  must_set_password boolean,
  created_at timestamptz,
  invited_at timestamptz,
  invited_by_email text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Admin privileges required.';
  end if;

  return query
  select
    aa.user_id,
    au.email,
    aa.username,
    aa.role,
    aa.must_set_password,
    aa.created_at,
    aa.invited_at,
    invited.email as invited_by_email
  from public.app_admins aa
  join auth.users au on au.id = aa.user_id
  left join auth.users invited on invited.id = aa.invited_by
  order by aa.created_at asc;
end;
$$;

grant execute on function public.list_app_admins() to authenticated, service_role;

-- Revokes an admin's role (deletes their app_admins row only — does not touch
-- the underlying auth.users account). Self-removal is blocked so an admin can
-- never lock themselves out via the Team screen.
create or replace function public.admin_remove_admin(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Admin privileges required.';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'You cannot remove your own admin access.';
  end if;

  delete from public.app_admins where user_id = p_user_id;
  return found;
end;
$$;

grant execute on function public.admin_remove_admin(uuid) to authenticated, service_role;

-- Self-scoped: called by an invited admin right after they successfully set
-- their password, to clear the setup flag on their own row.
create or replace function public.mark_admin_password_set()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.app_admins
    set must_set_password = false
    where user_id = auth.uid();
  return found;
end;
$$;

grant execute on function public.mark_admin_password_set() to authenticated, service_role;
