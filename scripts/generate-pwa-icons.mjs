// Generates the PWA icon sets in public/icons/ (main app) and
// public/icons-portal/ (admin portal, portal.weoutside.co.zw), plus the
// native Expo app icon + web favicon source files in assets/, all from the
// same square brand source images.
//
//   node scripts/generate-pwa-icons.mjs
//
// Uses @expo/image-utils (already a dependency of expo), which falls back to the
// bundled pure-JS jimp-compact when native `sharp` is not installed — so this
// works on any machine without extra setup. Each source should be a square,
// fully-opaque PNG with its mark inside the inner ~80% (maskable-safe zone).
//
// The portal source (assets/brand/app-icon-source-portal.png) is derived from
// the main source via scripts/generate-portal-icon-source.mjs — re-run that
// first if assets/brand/app-icon-source.png changes.

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateImageAsync } from "@expo/image-utils";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mainSrc = path.resolve(projectRoot, "assets/brand/app-icon-source.png");

const VARIANTS = [
  {
    src: mainSrc,
    outDir: path.resolve(projectRoot, "public/icons"),
  },
  {
    src: path.resolve(projectRoot, "assets/brand/app-icon-source-portal.png"),
    outDir: path.resolve(projectRoot, "public/icons-portal"),
  },
];

const TARGETS = [
  { name: "icon-192.png", size: 192 },
  { name: "icon-512.png", size: 512 },
  { name: "icon-maskable-512.png", size: 512 },
  { name: "apple-touch-icon.png", size: 180 },
  { name: "favicon-48.png", size: 48 },
];

// Native Expo app icon (app.json `icon`) + classic web favicon (app.json
// `web.favicon`) — written directly into assets/, not assets/brand/.
const STANDALONE_TARGETS = [
  { src: mainSrc, outDir: path.resolve(projectRoot, "assets"), name: "icon.png", size: 1024 },
  { src: mainSrc, outDir: path.resolve(projectRoot, "assets"), name: "favicon.png", size: 256 },
];

async function generateOne(src, outDir, name, size) {
  await fs.mkdir(outDir, { recursive: true });
  const { source } = await generateImageAsync(
    { projectRoot },
    { src, name, width: size, height: size, resizeMode: "cover" },
  );
  const dest = path.join(outDir, name);
  await fs.writeFile(dest, source);
  console.log(`✓ ${path.relative(projectRoot, dest)} (${size}x${size})`);
}

async function main() {
  for (const { src, outDir } of VARIANTS) {
    await fs.access(src).catch(() => {
      throw new Error(`Source icon not found: ${src}`);
    });

    for (const { name, size } of TARGETS) {
      await generateOne(src, outDir, name, size);
    }
  }

  for (const { src, outDir, name, size } of STANDALONE_TARGETS) {
    await generateOne(src, outDir, name, size);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
