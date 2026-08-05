-- Admin portal drops passwords: admins now sign in with the same email OTP the
-- consumer app uses, and admin rights are granted from the portal's Team tab.
--
-- Retired with the password flow:
--   lookup_admin_email_by_identifier() — resolved email-or-username to an email
--     so signInWithPassword had something to grant against.
--   mark_admin_password_set()          — cleared must_set_password after setup.
--   app_admins.username                — only ever an alternate login identifier.
--   app_admins.must_set_password       — there is no password to set.

drop function if exists public.lookup_admin_email_by_identifier(text);
drop function if exists public.mark_admin_password_set();

-- list_app_admins names both dropped columns in its RETURNS TABLE, and
-- `create or replace` cannot change a function's result type — drop first.
drop function if exists public.list_app_admins();

alter table public.app_admins
  drop column if exists username,
  drop column if exists must_set_password;

create function public.list_app_admins()
returns table (
  user_id uuid,
  email text,
  role text,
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
    au.email::text,
    aa.role,
    aa.created_at,
    aa.invited_at,
    invited.email::text as invited_by_email
  from public.app_admins aa
  join auth.users au on au.id = aa.user_id
  left join auth.users invited on invited.id = aa.invited_by
  order by aa.created_at asc;
end;
$$;

grant execute on function public.list_app_admins() to authenticated, service_role;

-- Email -> auth.users id for the admin-invite edge function: PostgREST can't
-- reach the auth schema, and paging auth.admin.listUsers() to find one address
-- is worse. service_role only — this is an existence oracle for any email.
create or replace function public.admin_user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;

revoke execute on function public.admin_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.admin_user_id_by_email(text) to service_role;
