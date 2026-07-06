-- Audit hardening (2026-07-04): lock down the two anonymous write paths flagged
-- in the full system audit — poll-vote impersonation and unauthenticated
-- submission spam. See we_outside_audit.md (M3, L1).

-- ── 1. Poll votes: server-authoritative voter identity ───────────────────────
-- Before: plan_poll_votes had INSERT/UPDATE policies of USING(true) /
-- WITH CHECK(true), so anyone with a poll's share link could overwrite another
-- voter's row, or impersonate a signed-in user by supplying their
-- "usr_<uuid>" voter_token. Replace direct writes with a SECURITY DEFINER RPC
-- that derives the token from auth.uid() for signed-in users and refuses spoofed
-- "usr_" tokens from anonymous callers. Public SELECT stays — the results UI
-- reads tallies directly.

drop policy if exists "Public cast poll votes" on public.plan_poll_votes;
drop policy if exists "Public update poll votes" on public.plan_poll_votes;

create or replace function public.cast_poll_vote(
  p_poll_id uuid,
  p_option_index integer,
  p_voter_name text,
  p_voter_token text
)
returns public.plan_poll_votes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_token text;
  v_option_count integer;
  v_result public.plan_poll_votes;
begin
  select jsonb_array_length(options) into v_option_count
  from public.plan_polls
  where id = p_poll_id;

  if v_option_count is null then
    raise exception 'Poll not found.';
  end if;

  if p_option_index < 0 or p_option_index >= v_option_count then
    raise exception 'Invalid option.';
  end if;

  if v_uid is not null then
    -- Signed-in: identity is server-authoritative; ignore any client token.
    v_token := 'usr_' || v_uid::text;
  else
    -- Anonymous: accept the caller's local token, but never let it impersonate a
    -- signed-in user and require a non-trivial length.
    v_token := coalesce(trim(p_voter_token), '');
    if v_token = '' or length(v_token) < 8 or left(v_token, 4) = 'usr_' then
      raise exception 'Invalid voter token.';
    end if;
  end if;

  insert into public.plan_poll_votes (poll_id, option_index, voter_name, voter_token)
  values (
    p_poll_id,
    p_option_index,
    nullif(trim(coalesce(p_voter_name, '')), ''),
    v_token
  )
  on conflict (poll_id, voter_token)
  do update set
    option_index = excluded.option_index,
    voter_name = excluded.voter_name
  returning * into v_result;

  return v_result;
end;
$$;

grant execute on function public.cast_poll_vote(uuid, integer, text, text)
  to anon, authenticated;

-- ── 2. Submissions: require authentication ───────────────────────────────────
-- Before: "Public insert submissions" WITH CHECK(true) let unauthenticated
-- callers (anon key alone, outside the app) spam the moderation queue. The app
-- is fully auth-gated, so restrict inserts to signed-in users. Admin management
-- ("Admins manage submissions") is unchanged.

drop policy if exists "Public insert submissions" on public.submissions;
create policy "Authenticated insert submissions"
  on public.submissions for insert
  to authenticated
  with check (true);
