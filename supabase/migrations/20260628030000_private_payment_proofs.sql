-- Make the payment-proofs storage bucket private.
--
-- BUG THIS FIXES: the bucket was created public:true with a "Public read"
-- policy, so EcoCash proof screenshots (phone numbers, names, balances — PII)
-- were readable by anyone who had/guessed the object URL.
--
-- FIX: flip the bucket to private and allow reads only to admins. The admin UI
-- (app/admin/payments.tsx) now renders proofs via short-lived signed URLs, and
-- the upgrade flow stores the object PATH rather than a public URL.

UPDATE storage.buckets SET public = false WHERE id = 'payment-proofs';

-- Remove the blanket public-read policy.
DROP POLICY IF EXISTS "Public read for payment proofs" ON storage.objects;

-- Admins (and the service role, implicitly) can read proofs to verify payments.
DROP POLICY IF EXISTS "Admins read payment proofs" ON storage.objects;
CREATE POLICY "Admins read payment proofs"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'payment-proofs' AND public.is_app_admin());

-- NOTE: the existing "Authenticated users can upload payment proofs" INSERT
-- policy is intentionally left in place so users can still submit proofs.
