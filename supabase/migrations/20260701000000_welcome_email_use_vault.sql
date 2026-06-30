-- Switch the welcome-email trigger from database GUCs to Supabase Vault.
--
-- Hosted Supabase blocks `ALTER DATABASE postgres SET app.settings.*` (the
-- postgres role does not own the postgres database → ERROR 42501). Vault is the
-- supported store for secrets a SECURITY DEFINER trigger needs to read.
--
-- OPERATOR SETUP (run once in the SQL editor; values are examples — the secret
-- must match WELCOME_HOOK_SECRET on the edge function):
--   select vault.create_secret(
--     'https://<project-ref>.functions.supabase.co/send-welcome-email',
--     'welcome_fn_url');
--   select vault.create_secret('<long-random-string>', 'welcome_hook_secret');
-- To change a value later use vault.update_secret(id, new_value, name).

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_full_name text;
  v_avatar    text;
  v_url       text;
  v_secret    text;
begin
  -- Mirror the client's syncUserProfile derivation (lib/gamification.ts).
  v_full_name := coalesce(
    nullif(NEW.raw_user_meta_data->>'full_name', ''),
    nullif(NEW.raw_user_meta_data->>'name', ''),
    split_part(coalesce(NEW.email, ''), '@', 1),
    'Explorer'
  );
  v_avatar := NEW.raw_user_meta_data->>'avatar_url';

  -- 1) Ensure a profile row exists; never block signup on profile errors.
  begin
    insert into public.user_public_profiles (id, full_name, avatar_url, city)
    values (NEW.id, v_full_name, v_avatar, 'Harare')
    on conflict (id) do nothing;
  exception when others then
    null;
  end;

  -- 2) Read the function URL + shared secret from Vault. If Vault is empty or
  --    inaccessible, v_url stays NULL and the email step is skipped cleanly.
  begin
    select decrypted_secret into v_url
      from vault.decrypted_secrets where name = 'welcome_fn_url' limit 1;
    select decrypted_secret into v_secret
      from vault.decrypted_secrets where name = 'welcome_hook_secret' limit 1;
  exception when others then
    v_url := null;
  end;

  -- 3) Fire the welcome email once; never block signup on mail failure.
  if NEW.email is not null and v_url is not null and v_url <> '' then
    begin
      perform net.http_post(
        url     := v_url,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-welcome-secret', coalesce(v_secret, '')
        ),
        body    := jsonb_build_object(
          'email',  NEW.email,
          'userId', NEW.id,
          'name',   v_full_name
        )
      );
      update public.user_public_profiles
        set welcomed_at = now()
        where id = NEW.id and welcomed_at is null;
    exception when others then
      null;
    end;
  end if;

  return NEW;
end;
$$;
