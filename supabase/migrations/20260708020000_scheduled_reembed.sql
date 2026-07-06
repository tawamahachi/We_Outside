-- ════════════════════════════════════════════════════════════════════════════
-- Scheduled re-embedding: pg_cron job that invokes the embed-venues Edge
-- Function whenever venues are flagged (needs_reembed), so embeddings stay
-- fresh without anyone running scripts/generate-embeddings.ts manually.
--
-- Mirrors the welcome-email pattern (20260701000000): the function URL and
-- shared secret live in Supabase Vault; the edge function checks the secret
-- in constant time (verify_jwt = false).
--
-- OPERATOR SETUP (run once in the SQL editor; secret must match the
-- EMBED_HOOK_SECRET function secret):
--   select vault.create_secret(
--     'https://<project-ref>.supabase.co/functions/v1/embed-venues',
--     'embed_fn_url');
--   select vault.create_secret('<long-random-string>', 'embed_hook_secret');
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists pg_cron;

create or replace function public.invoke_embed_venues()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_url    text;
  v_secret text;
begin
  -- Nothing flagged → nothing to do (keeps the hourly tick free).
  if not exists (select 1 from public.restaurants where needs_reembed limit 1) then
    return;
  end if;

  begin
    select decrypted_secret into v_url
      from vault.decrypted_secrets where name = 'embed_fn_url' limit 1;
    select decrypted_secret into v_secret
      from vault.decrypted_secrets where name = 'embed_hook_secret' limit 1;
  exception when others then
    v_url := null;
  end;

  -- Vault not configured → skip cleanly (manual script still works).
  if v_url is null or v_url = '' then
    return;
  end if;

  perform net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-embed-secret', coalesce(v_secret, '')
    ),
    body    := '{}'::jsonb
  );
end;
$$;

-- Hourly at :15. The edge function processes up to 20 venues per run, so a
-- large backlog drains over a few hours; typical menu edits clear next tick.
select cron.schedule('embed-venues', '15 * * * *', 'select public.invoke_embed_venues()');
