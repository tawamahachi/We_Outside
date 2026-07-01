// Generates the PWA icon set in public/icons/ from a single square source image.
//
//   node scripts/generate-pwa-icons.mjs
//
// Uses @expo/image-utils (already a dependency of expo), which falls back to the
// bundled pure-JS jimp-compact when native `sharp` is not installed — so this
// works on any machine without extra setup. The source should be a square,
// fully-opaque PNG with its mark inside the inner ~80% (maskable-safe zone).

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateImageAsync } from "@expo/image-utils";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(projectRoot, "assets/brand/app-icon-source.png");
const OUT_DIR = path.resolve(projectRoot, "public/icons");

const TARGETS = [
  { name: "icon-192.png", size: 192 },
  { name: "icon-512.png", size: 512 },
  { name: "icon-maskable-512.png", size: 512 },
  { name: "apple-touch-icon.png", size: 180 },
];

async function main() {
  await fs.access(SRC).catch(() => {
    throw new Error(`Source icon not found: ${SRC}`);
  });
  await fs.mkdir(OUT_DIR, { recursive: true });

  for (const { name, size } of TARGETS) {
    const { source } = await generateImageAsync(
      { projectRoot },
      { src: SRC, name, width: size, height: size, resizeMode: "cover" },
    );
    const dest = path.join(OUT_DIR, name);
    await fs.writeFile(dest, source);
    console.log(`✓ ${path.relative(projectRoot, dest)} (${size}x${size})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
