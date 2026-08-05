-- Lets a full admin flip an existing member between 'admin' and 'editor' from
-- the Team roster. Until now the only way to change a role was to re-submit the
-- address through admin-invite, which also re-sends the "you're an admin" email
-- — wrong shape for a demotion.

create or replace function public.admin_set_admin_role(p_user_id uuid, p_role text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_full_admin() then
    raise exception 'Admin privileges required.';
  end if;

  if p_role not in ('admin', 'editor') then
    raise exception 'Invalid role: %', p_role;
  end if;

  -- Same reasoning as admin_remove_admin's self-check: demoting yourself is a
  -- one-way door — an editor can't reach the Team tab to undo it. It also makes
  -- "zero admins" unreachable, since only an admin can demote and never itself.
  if p_user_id = auth.uid() then
    raise exception 'You cannot change your own role.';
  end if;

  update public.app_admins set role = p_role where user_id = p_user_id;
  return found;
end;
$$;

grant execute on function public.admin_set_admin_role(uuid, text) to authenticated, service_role;
