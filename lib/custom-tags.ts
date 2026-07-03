import { supabase } from './supabase';

/**
 * Admin-added tag options, layered on top of the fixed taxonomies in
 * lib/vibes.ts (vibes) and lib/venue-tags.ts (cuisines, activities). Lets an
 * admin introduce a brand new tag from the admin portal and remove ones they
 * added, without a code deploy. See migration 20260702030000_custom_tags.
 *
 * `custom_tags` isn't in the generated lib/database.types.ts yet (that file
 * is regenerated from the live schema, not hand-edited), so queries here go
 * through `supabase as any` — the same escape hatch the admin screens already
 * use for tables ahead of a fresh `supabase gen types` run.
 */

export type TagType = 'vibe' | 'cuisine' | 'activity';

export interface CustomTag {
  id: string;
  type: TagType;
  key: string;
  label: string;
  /** Vibe category bucket (aesthetic/setting/energy/occasion); null for cuisine/activity. */
  category: string | null;
  created_at: string;
}

/** Normalise a typed label to a stable key — lowercase, trimmed, single-spaced. */
export function normalizeTagKey(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function fetchCustomTags(): Promise<CustomTag[]> {
  const { data, error } = await (supabase as any)
    .from('custom_tags')
    .select('*')
    .order('label');
  if (error) throw new Error(error.message ?? 'Failed to load custom tags.');
  return (data ?? []) as CustomTag[];
}

export async function addCustomTag(input: {
  type: TagType;
  label: string;
  category?: string | null;
}): Promise<CustomTag> {
  const label = input.label.trim();
  if (!label) throw new Error('Tag name is required.');

  const { data, error } = await (supabase as any)
    .from('custom_tags')
    .insert([{ type: input.type, key: normalizeTagKey(label), label, category: input.category ?? null }])
    .select()
    .single();

  if (error) {
    if (error.code === '23505') throw new Error(`"${label}" already exists.`);
    throw new Error(error.message ?? 'Failed to add tag.');
  }
  return data as CustomTag;
}

export async function deleteCustomTag(id: string): Promise<void> {
  const { error } = await (supabase as any).from('custom_tags').delete().eq('id', id);
  if (error) throw new Error(error.message ?? 'Failed to remove tag.');
}
