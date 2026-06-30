-- Welcome email + server-side profile creation.
--
-- Adds an AFTER INSERT trigger on auth.users that (1) guarantees a
-- public.user_public_profiles row exists for every new user — both Google and
-- email-OTP signups — instead of relying solely on the client's syncUserProfile,
-- and (2) fires a one-time welcome email via the `send-welcome-email` edge
-- function (called over pg_net). Both steps are wrapped so a failure can never
-- block account creation.
--
-- OPERATOR SETUP (post-deploy, NOT committed — no secret lives in this file):
--   The trigger reads the function URL + shared secret from database settings.
--   Set them once (values are examples):
--     ALTER DATABASE postgres
--       SET app.settings.welcome_fn_url =
--         'https://<project-ref>.functions.supabase.co/send-welcome-email';
--     ALTER DATABASE postgres
--       SET app.settings.welcome_hook_secret = '<long-random-string>';
--   The secret MUST match WELCOME_HOOK_SECRET set on the edge function
--   (`supabase secrets set WELCOME_HOOK_SECRET=...`). Until these settings are
--   present the profile row is still created; the email step is simply skipped.
--   (Supabase Vault is an alternative store for the secret if preferred.)

-- pg_net powers the async outbound HTTP call from the trigger.
create extension if not exists pg_net;

-- One-time idempotency / audit marker for the welcome email.
alter table public.user_public_profiles
  add column if not exists welcomed_at timestamptz;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_full_name text;
  v_avatar    text;
  v_url       text := current_setting('app.settings.welcome_fn_url', true);
  v_secret    text := current_setting('app.settings.welcome_hook_secret', true);
begin
  -- Mirror the client's syncUserProfile derivation (lib/gamification.ts).
  v_full_name := coalesce(
    nullif(NEW.raw_user_meta_data->>'full_name', ''),
    nullif(NEW.raw_user_meta_data->>'name', ''),
    split_part(coalesce(NEW.email, ''), '@', 1),
    'Explorer'
  );
  v_avatar := NEW.raw_user_meta_data->>'avatar_url';

  -- 1) Ensure a profile row exists. Leave username NULL (the client backfills a
  --    unique handle); never block signup if this fails.
  begin
    insert into public.user_public_profiles (id, full_name, avatar_url, city)
    values (NEW.id, v_full_name, v_avatar, 'Harare')
    on conflict (id) do nothing;
  exception when others then
    null;
  end;

  -- 2) Fire the welcome email once. Skipped cleanly when settings are unset.
  --    pg_net is async; we mark welcomed_at on enqueue so it isn't re-attempted.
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
      -- Never block auth on mail failure.
      null;
    end;
  end if;

  return NEW;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
