-- Fix: Team screen errored with "structure of query does not match function
-- result type" whenever list_app_admins() ran.
--
-- auth.users.email is character varying(255), but the function declares its
-- email / invited_by_email OUT columns as text. plpgsql RETURN QUERY is strict
-- about OUT-column types, so returning a varchar into a text column raises
-- 42804. Cast the two auth.users.email references to text; every other column
-- already matches (app_admins.role/username/created_at/invited_at, etc.).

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
    au.email::text,
    aa.username,
    aa.role,
    aa.must_set_password,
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
