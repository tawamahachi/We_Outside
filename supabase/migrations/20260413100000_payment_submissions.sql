-- ─── payment_submissions table ───────────────────────────────────────────────

create table if not exists public.payment_submissions (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  -- who submitted
  user_id         uuid references auth.users(id) on delete set null,
  user_email      text,

  -- what they're paying for
  tier            text not null,               -- vibe_pass | spot_partner | city_curator
  billing_cycle   text not null default 'annual', -- annual | monthly
  amount_usd      numeric(8,2) not null,
  payment_method  text not null default 'ecocash',

  -- payment details
  ecocash_reference  text,                     -- optional reference number from sender
  proof_url          text,                     -- public URL of uploaded screenshot

  -- admin workflow
  status          text not null default 'pending',  -- pending | approved | rejected
  admin_note      text,
  reviewed_by     text,
  reviewed_at     timestamptz
);

-- Updated_at trigger
create or replace function public.set_payment_submission_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_payment_submission_updated_at on public.payment_submissions;
create trigger trg_payment_submission_updated_at
  before update on public.payment_submissions
  for each row execute function public.set_payment_submission_updated_at();

-- ─── RLS ──────────────────────────────────────────────────────────────────────
alter table public.payment_submissions enable row level security;

-- Users can insert their own submissions
create policy "Users can submit payments"
  on public.payment_submissions for insert
  with check (auth.uid() = user_id or user_id is null);

-- Users can read their own submissions
create policy "Users can view own submissions"
  on public.payment_submissions for select
  using (auth.uid() = user_id);

-- Service role (admin) has full access via service key — no RLS needed for that

-- ─── Storage bucket for proof images ─────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', true)
on conflict (id) do nothing;

-- Allow authenticated users to upload to payment-proofs
create policy "Authenticated users can upload payment proofs"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'payment-proofs');

-- Public read for admin portal
create policy "Public read for payment proofs"
  on storage.objects for select
  using (bucket_id = 'payment-proofs');
