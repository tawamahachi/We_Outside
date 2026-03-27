export interface StorageTransformOptions {
  width?: number;
  height?: number;
  quality?: number;
  resize?: "cover" | "contain" | "fill";
}

export function normalizeTransformOptions(
  options: StorageTransformOptions = {},
): StorageTransformOptions | undefined {
  const width = options.width && options.width > 0 ? Math.round(options.width) : undefined;
  const height = options.height && options.height > 0 ? Math.round(options.height) : undefined;
  const quality = options.quality && options.quality > 0 ? Math.round(options.quality) : undefined;

  if (!width && !height && !quality && !options.resize) {
    return undefined;
  }

  return {
    width,
    height,
    quality,
    resize: options.resize,
  };
}

export function extractStoragePathFromPublicUrl(
  publicUrl: string,
  bucket: string,
): string | null {
  if (!publicUrl) return null;

  const marker = `/storage/v1/object/public/${bucket}/`;
  const index = publicUrl.indexOf(marker);
  if (index === -1) return null;

  return decodeURIComponent(publicUrl.slice(index + marker.length).split("?")[0]);
}
