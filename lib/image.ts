import { supabase } from "./supabase";
import {
  extractStoragePathFromPublicUrl,
  normalizeTransformOptions,
  type StorageTransformOptions,
} from "./image-utils";

export { extractStoragePathFromPublicUrl, normalizeTransformOptions };
export type { StorageTransformOptions };

export function getStorageImageUrl(
  bucket: string,
  storagePath: string,
  transform?: StorageTransformOptions,
): string {
  const normalized = normalizeTransformOptions(transform);
  const { data } = supabase.storage.from(bucket).getPublicUrl(storagePath, normalized ? {
    transform: normalized,
  } as any : undefined);

  return data.publicUrl;
}

export function optimizeSupabaseImageUrl(
  publicUrl: string,
  bucket: string,
  transform?: StorageTransformOptions,
): string {
  const storagePath = extractStoragePathFromPublicUrl(publicUrl, bucket);
  if (!storagePath) return publicUrl;
  return getStorageImageUrl(bucket, storagePath, transform);
}
