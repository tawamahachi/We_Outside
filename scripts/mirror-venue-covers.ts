/**
 * mirror-venue-covers.ts
 *
 * Repairs blank venue covers. The scrape stored Google-hosted thumbnails on
 * locations.thumbnail; the `gps-cs-s/AHVAwe...` family expires and every one of
 * them now 403s (= a silently blank card). The `/p/AF1Qip...` family does NOT
 * expire, and the scrape also kept a whole gallery in locations.images — so the
 * fix needs no Places API key: find a still-live URL in the gallery, download it,
 * and mirror it into our own restaurant-images bucket so it can never rot again.
 *
 * Usage:
 *   npx tsx scripts/mirror-venue-covers.ts --dry-run     # report only, no writes
 *   npx tsx scripts/mirror-venue-covers.ts               # mirror + update thumbnails
 *   npx tsx scripts/mirror-venue-covers.ts --limit 10    # first N repairs only
 *   npx tsx scripts/mirror-venue-covers.ts --self-check  # unit-check the picker
 *
 * Requires EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.
 * Locations with no live gallery URL are listed at the end — those need a hero
 * photo uploaded in the admin panel.
 */

import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import assert from "assert";

config();

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const BUCKET = "restaurant-images";

const dryRun = process.argv.includes("--dry-run");
const limitArg = process.argv.indexOf("--limit");
const limit = limitArg > -1 ? Number(process.argv[limitArg + 1]) : Infinity;

/** Gallery tabs that never make a good cover. */
const BAD_TITLES = new Set(["menu", "videos", "video"]);

interface GalleryEntry {
  title?: string;
  image?: string;
}

/**
 * Ordered list of URLs worth trying as a cover, best first.
 * Stable `/p/AF1Qip` URLs before the expiring `gps-cs-s` ones, menu/video tabs
 * dropped, size token raised so we mirror a full-resolution image rather than
 * the 224px scrape thumbnail.
 */
export function pickCandidates(gallery: GalleryEntry[]): string[] {
  const usable = gallery.filter(
    (g) => g.image?.startsWith("http") && !BAD_TITLES.has((g.title ?? "").toLowerCase()),
  );
  const stable = usable.filter((g) => g.image!.includes("/p/AF1Qip"));
  const rest = usable.filter((g) => !g.image!.includes("/p/AF1Qip"));

  const urls: string[] = [];
  for (const g of [...stable, ...rest]) {
    const base = g.image!.split("=")[0];
    urls.push(`${base}=s1600`, g.image!); // upsized, then the original as-is
  }
  return [...new Set(urls)];
}

/**
 * Run `worker` over `items` a few at a time.
 * ponytail: firing all ~140 probes at once gets us throttled by
 * lh3.googleusercontent.com, and a throttled probe looks exactly like a dead
 * image — which silently misfiles live venues as unrecoverable. Cap it.
 */
async function mapPooled<T>(items: T[], size: number, worker: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(size, queue.length) }, async () => {
      while (queue.length) await worker(queue.shift()!);
    }),
  );
}

/** locations.images is a text column holding a JSON array. */
function parseGallery(raw: unknown): GalleryEntry[] {
  if (Array.isArray(raw)) return raw as GalleryEntry[];
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function fetchImage(
  url: string,
): Promise<{ bytes: ArrayBuffer; contentType: string } | null> {
  let res = await fetch(url).catch(() => null);
  if (res?.status === 429 || res?.status === 503) {
    await new Promise((r) => setTimeout(r, 2000));
    res = await fetch(url).catch(() => null);
  }
  if (!res?.ok) return null;
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/")) return null;
  const bytes = await res.arrayBuffer();
  // Google serves a 1-2KB "no image" pixel for some dead ids.
  if (bytes.byteLength < 4096) return null;
  return { bytes, contentType };
}

function selfCheck() {
  const gallery: GalleryEntry[] = [
    { title: "All", image: "https://x/gps-cs-s/DEAD=w224-h298-k-no" },
    { title: "Menu", image: "https://x/p/AF1QipMENU=w224-h316-k-no" },
    { title: "Food & drink", image: "https://x/p/AF1QipGOOD=w529-h298-k-no" },
    { title: "Videos", image: "https://x/gps-cs-s/VID=w224" },
    { title: "Broken", image: undefined },
  ];
  const out = pickCandidates(gallery);
  assert.equal(out[0], "https://x/p/AF1QipGOOD=s1600", "stable /p/ url must win");
  assert.ok(!out.some((u) => u.includes("AF1QipMENU")), "menu tab must be dropped");
  assert.ok(!out.some((u) => u.includes("VID")), "videos tab must be dropped");
  assert.ok(out.includes("https://x/gps-cs-s/DEAD=s1600"), "gps urls kept as fallback");
  assert.equal(new Set(out).size, out.length, "no duplicates");
  assert.deepEqual(pickCandidates([]), []);
  console.log("✅  pickCandidates self-check passed");
}

async function main() {
  if (process.argv.includes("--self-check")) return selfCheck();

  if (!supabaseUrl || !serviceRoleKey) {
    console.error("❌  Set EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env");
    process.exit(1);
  }
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { data: locations, error } = await supabase
    .from("locations")
    .select("id, title, thumbnail, images")
    .not("thumbnail", "is", null);

  if (error || !locations) {
    console.error("❌  Failed to load locations:", error?.message);
    process.exit(1);
  }

  // Anything already on our own storage is safe by definition — skip without a
  // network round-trip. Everything else gets probed for liveness.
  const external = locations.filter((l) => !l.thumbnail!.includes(supabaseUrl));
  console.log(
    `${locations.length} locations with a thumbnail, ${external.length} externally hosted. Probing…`,
  );

  const broken: typeof external = [];
  await mapPooled(external, 8, async (l) => {
    const res = await fetch(l.thumbnail!).catch(() => null);
    if (!res?.ok) broken.push(l);
  });
  console.log(`${broken.length} dead thumbnails.${dryRun ? " (dry run)" : ""}\n`);

  let repaired = 0;
  const unrecoverable: string[] = [];

  for (const loc of broken) {
    if (repaired >= limit) break;

    const candidates = pickCandidates(parseGallery(loc.images));
    let image: Awaited<ReturnType<typeof fetchImage>> = null;
    let sourceUrl = "";
    for (const url of candidates) {
      image = await fetchImage(url);
      if (image) {
        sourceUrl = url;
        break;
      }
    }

    if (!image) {
      unrecoverable.push(`${loc.title} (${loc.id})`);
      continue;
    }

    const ext = image.contentType.split("/")[1]?.split("+")[0] ?? "jpg";
    const path = `covers/${loc.id}.${ext}`;

    if (dryRun) {
      console.log(`  would mirror  ${loc.title} ← ${sourceUrl.slice(0, 70)}…`);
      repaired++;
      continue;
    }

    // ponytail: fixed path + upsert keeps re-runs idempotent. A repaired
    // thumbnail is live on the next run, so a location is only ever written once
    // — no CDN-cache staleness to worry about in practice.
    const upload = await supabase.storage
      .from(BUCKET)
      .upload(path, image.bytes, {
        contentType: image.contentType,
        cacheControl: "31536000",
        upsert: true,
      });
    if (upload.error) {
      console.error(`  ✗ ${loc.title}: upload failed — ${upload.error.message}`);
      continue;
    }

    const publicUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    const { error: updateError } = await supabase
      .from("locations")
      .update({ thumbnail: publicUrl })
      .eq("id", loc.id);

    if (updateError) {
      console.error(`  ✗ ${loc.title}: db update failed — ${updateError.message}`);
      continue;
    }

    repaired++;
    console.log(`  ✓ ${loc.title}  (${Math.round(image.bytes.byteLength / 1024)}KB)`);
  }

  console.log(`\n${dryRun ? "Would repair" : "Repaired"}: ${repaired}/${broken.length}`);
  if (unrecoverable.length) {
    console.log(
      `\nNo live image in the gallery — needs a hero photo uploaded in the admin panel (${unrecoverable.length}):`,
    );
    unrecoverable.forEach((name) => console.log(`  · ${name}`));
  }
}

main();
