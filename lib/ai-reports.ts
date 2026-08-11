import { supabase } from "./supabase";

/**
 * Reporting offensive / wrong AI output. Google Play's Generative AI policy
 * requires an in-app path for this on every surface that shows model output;
 * see supabase/migrations/20260810010000_ai_content_reports.sql.
 */
export type AiSurface = "plan" | "concierge" | "combo";

/** Matches the CHECK on ai_content_reports.content — trim rather than 400. */
const MAX_CONTENT = 8000;

export async function reportAiContent(
  surface: AiSurface,
  content: string,
  reason?: string,
): Promise<void> {
  const body = content.trim().slice(0, MAX_CONTENT);
  if (!body) return;

  // `as any`: ai_content_reports isn't in the generated lib/database.types.ts
  // until the migration is applied and types are regenerated (same pattern as
  // lib/promos.ts). user_id defaults to auth.uid() in the table.
  const { error } = await (supabase as any).from("ai_content_reports").insert({
    surface,
    content: body,
    reason: reason?.trim().slice(0, 500) || null,
  });

  // 23505 = unique violation on the (user_id, md5(content)) dedupe index. The
  // user already reported this exact output, so the report landed — not an error
  // worth showing them.
  if (error && error.code !== "23505") throw error;
}
