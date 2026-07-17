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
  // ponytail: transform is ignored — Supabase image transformations are not
  // enabled on this project's plan, and /render/image/... URLs 403
  // ("FeatureNotEnabled") = blank covers. Serve the plain public object URL;
  // re-plumb `transform` through getPublicUrl if the feature is ever enabled.
  void transform;
  const { data } = supabase.storage.from(bucket).getPublicUrl(storagePath);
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
