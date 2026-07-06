-- ════════════════════════════════════════════════════════════════════════════
-- RAG hardening (follow-up to 20260707000000_vector_embeddings.sql):
--
-- 1. Drop the authenticated-role write policy on venue_embeddings. It let ANY
--    signed-in user insert/overwrite/delete every embedding (search-index
--    poisoning). Writes only happen via scripts/generate-embeddings.ts using
--    the service-role key, which bypasses RLS — no client write path is needed.
--
-- 2. Pin search_path on the functions added by the vector migration, matching
--    the audit-hardening standard applied to the rest of the schema.
-- ════════════════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "Auth manage venue_embeddings" ON venue_embeddings;

ALTER FUNCTION match_venues(vector, int, float) SET search_path = public;
ALTER FUNCTION flag_reembed_from_child() SET search_path = public;
ALTER FUNCTION flag_reembed_self() SET search_path = public;
