/**
 * Pure validation for a partner-onboarding submission.
 *
 * Lives in its own module (no supabase / react-native / expo imports) so the
 * exact same rules run in three places:
 *   - the public form            (`app/partner/[token].tsx`)
 *   - the `partner-intake` Edge Function, via the `_shared` copy that
 *     `scripts/sync-shared.mjs` makes on every `npm run deploy:edge`
 *   - the Node vitest suite      (`tests/lib/partner-intake.test.ts`)
 *
 * The form uses it to disable the submit button; the function uses it as the
 * actual gate. Never trust the form — the partner is anonymous and the token
 * is the only thing standing between the internet and this endpoint.
 *
 * Never edit the `supabase/functions/_shared` copy directly.
 */

/** Matches the price chips in components/admin/AddVenueWizard.tsx. */
export const PARTNER_PRICE_RANGES = ["$", "$$", "$$$", "$$$$"] as const;

/**
 * Zimbabwe-ish bounding box. Not a security control — a sanity check that
 * catches a swapped lat/lng (the single most common way a pin ends up in the
 * Indian Ocean) before it reaches the map.
 */
export const ZW_BOUNDS = {
  minLat: -23.0,
  maxLat: -15.0,
  minLng: 25.0,
  maxLng: 34.0,
} as const;

/** Enough for a cover, a few ambiance shots and a multi-page menu. */
export const MAX_PARTNER_PHOTOS = 20;

/**
 * What a partner may upload.
 *
 * Photos of the room have to be images; a MENU is whatever the venue already
 * has — a PDF from their designer, a spreadsheet, a Word doc, or eight phone
 * photos of a laminated card. We take all of it and type it up, so the allow
 * list is a safety rail (no .exe, no .html) rather than a format preference.
 */
export const IMAGE_EXTS = ["jpg", "jpeg", "png", "webp", "heic", "heif", "gif"];
export const DOC_EXTS = [
  "pdf", "csv", "tsv", "txt", "rtf",
  "doc", "docx", "odt", "pages",
  "xls", "xlsx", "ods", "numbers",
];
export const ALLOWED_UPLOAD_EXTS = [...IMAGE_EXTS, ...DOC_EXTS];

/** Lowercase extension of a filename, path or URL — "" when there isn't one. */
export function fileExt(nameOrPath: string): string {
  const base = String(nameOrPath).split(/[?#]/)[0].split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

export function isImageFile(nameOrPath: string): boolean {
  return IMAGE_EXTS.includes(fileExt(nameOrPath));
}

/**
 * The extension to store a picked file under.
 *
 * Order matters. The picker's `name` is the only reliable source: on web
 * expo-image-picker hands back a `data:` URI with no extension at all (this is
 * why photo upload failed there), and an Office mime type is a 60-character
 * `vnd.openxmlformats-…` string whose subtype is useless. Returns "" when we
 * can't place the file, so the caller can say which formats it takes instead
 * of letting the server answer with a bare 400.
 */
export function uploadExt(file: {
  name?: string | null;
  mimeType?: string | null;
  uri?: string | null;
}): string {
  const fromName = fileExt(file.name ?? "");
  if (ALLOWED_UPLOAD_EXTS.includes(fromName)) return fromName;

  const subtype = (file.mimeType ?? "").split("/")[1]?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (ALLOWED_UPLOAD_EXTS.includes(subtype)) return subtype;

  const fromUri = fileExt(file.uri ?? "");
  if (ALLOWED_UPLOAD_EXTS.includes(fromUri)) return fromUri;

  return "";
}

const MAX_NAME = 120;
const MAX_DESCRIPTION = 1000;
const MAX_ADDRESS = 300;
const MAX_SHORT = 120;
const MAX_TAGS = 12;

export type PartnerPhotoKind = "hero" | "ambiance" | "menu";

export interface PartnerPhoto {
  /** Storage path inside the `restaurant-photos` bucket. */
  path: string;
  kind: PartnerPhotoKind;
}

export interface PartnerPayload {
  name: string;
  description: string;
  priceRange: string;
  cuisines: string[];
  vibes: string[];
  activities: string[];
  category: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  website: string;
  contactName: string;
  contactPhone: string;
  photos: PartnerPhoto[];
}

export type PartnerValidation =
  | { ok: true; payload: PartnerPayload }
  | { ok: false; error: string };

const PHOTO_KINDS: PartnerPhotoKind[] = ["hero", "ambiance", "menu"];

function str(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function tags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const entry of value) {
    const tag = str(entry, 60);
    if (tag) seen.add(tag);
    if (seen.size >= MAX_TAGS) break;
  }
  return [...seen];
}

/** Accepts a number or the numeric string a TextInput hands back. */
function coord(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * `restaurants.slug` is UNIQUE and the partner never sees it — derive it from
 * the name at approval time. Same rule as `toSlug` in AddVenueWizard.tsx.
 */
export function toPartnerSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Validate and normalise a raw submission.
 *
 * Long free-text fields are truncated rather than rejected — a partner who
 * pastes their whole "about us" page should not lose the form. Only the things
 * that would produce a broken venue are hard errors.
 */
export function validatePartnerPayload(raw: unknown): PartnerValidation {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Nothing was submitted." };
  }
  const input = raw as Record<string, unknown>;

  const name = str(input.name, MAX_NAME);
  if (name.length < 2) {
    return { ok: false, error: "Venue name is required." };
  }
  if (!toPartnerSlug(name)) {
    return { ok: false, error: "Venue name needs at least one letter or number." };
  }

  const priceRange = str(input.priceRange, 4);
  if (priceRange && !PARTNER_PRICE_RANGES.includes(priceRange as never)) {
    return { ok: false, error: "Pick one of the price ranges." };
  }

  const latitude = coord(input.latitude);
  const longitude = coord(input.longitude);
  // Both or neither: half a coordinate puts a pin on the equator.
  if ((latitude === null) !== (longitude === null)) {
    return { ok: false, error: "Set the map pin, or leave it unset entirely." };
  }
  if (latitude !== null && longitude !== null) {
    if (
      latitude < ZW_BOUNDS.minLat ||
      latitude > ZW_BOUNDS.maxLat ||
      longitude < ZW_BOUNDS.minLng ||
      longitude > ZW_BOUNDS.maxLng
    ) {
      return {
        ok: false,
        error: "That pin isn't in Zimbabwe — drop it on the venue and try again.",
      };
    }
  }

  const rawPhotos = Array.isArray(input.photos) ? input.photos : [];
  if (rawPhotos.length > MAX_PARTNER_PHOTOS) {
    return { ok: false, error: `Up to ${MAX_PARTNER_PHOTOS} photos, please.` };
  }
  const photos: PartnerPhoto[] = [];
  for (const entry of rawPhotos) {
    if (!entry || typeof entry !== "object") continue;
    const photo = entry as Record<string, unknown>;
    const path = str(photo.path, 300);
    const kind = str(photo.kind, 20) as PartnerPhotoKind;
    if (!path || !PHOTO_KINDS.includes(kind)) continue;
    // The function hands out signed upload URLs under this prefix only, so a
    // path outside it means someone hand-rolled the request to point us at
    // another venue's storage objects.
    if (!path.startsWith("partner-intake/")) {
      return { ok: false, error: "Unexpected photo path." };
    }
    photos.push({ path, kind });
  }

  return {
    ok: true,
    payload: {
      name,
      description: str(input.description, MAX_DESCRIPTION),
      priceRange,
      cuisines: tags(input.cuisines),
      vibes: tags(input.vibes),
      activities: tags(input.activities),
      category: str(input.category, MAX_SHORT),
      address: str(input.address, MAX_ADDRESS),
      latitude,
      longitude,
      phone: str(input.phone, MAX_SHORT),
      website: str(input.website, MAX_SHORT * 2),
      contactName: str(input.contactName, MAX_SHORT),
      contactPhone: str(input.contactPhone, MAX_SHORT),
      photos,
    },
  };
}
