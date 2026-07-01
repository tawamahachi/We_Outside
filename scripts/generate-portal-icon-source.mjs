// Derives the admin-portal brand mark from the main app icon by swapping the
// background/foreground colors (cream bg + green "wo" instead of green bg +
// cream "wo"). The coral sparkle accent is left untouched.
//
//   node scripts/generate-portal-icon-source.mjs
//
// Re-run this whenever assets/brand/app-icon-source.png changes.
//
// Each pixel is decomposed as a weighted blend of three reference colors
// (green, cream, coral) sampled from the source image, via least-squares
// projection onto the green/cream basis (coral as origin). This reconstructs
// anti-aliased edges correctly after the green<->cream swap instead of
// leaving fringes behind, since grain/AA blends are preserved as continuous
// weights rather than hard-thresholded.

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(projectRoot, "assets/brand/app-icon-source.png");
const DEST = path.resolve(projectRoot, "assets/brand/app-icon-source-portal.png");

// Sampled from the source image (see scratch analysis): background green,
// monogram cream, sparkle coral.
const GREEN = [0x28, 0x44, 0x36];
const CREAM = [0xf0, 0xee, 0xe0];
const CORAL = [0xec, 0x88, 0x74];

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

async function main() {
  const png = PNG.sync.read(await fs.readFile(SRC));
  const out = new PNG({ width: png.width, height: png.height });

  const u = sub(GREEN, CORAL); // axis toward green
  const v = sub(CREAM, CORAL); // axis toward cream
  const uu = dot(u, u);
  const uv = dot(u, v);
  const vv = dot(v, v);
  const det = uu * vv - uv * uv;

  for (let i = 0; i < png.data.length; i += 4) {
    const p = [png.data[i], png.data[i + 1], png.data[i + 2]];
    const a = png.data[i + 3];
    const d = sub(p, CORAL);
    const ud = dot(u, d);
    const vd = dot(v, d);

    const wg = (ud * vv - vd * uv) / det;
    const wc = (uu * vd - uv * ud) / det;
    const wr = 1 - wg - wc;

    // Reconstruction residual: how well the 3-color model explains this
    // pixel. Large residual (unexpected color) => leave pixel untouched.
    const recon = [
      CORAL[0] + wg * u[0] + wc * v[0],
      CORAL[1] + wg * u[1] + wc * v[1],
      CORAL[2] + wg * u[2] + wc * v[2],
    ];
    const err = Math.hypot(p[0] - recon[0], p[1] - recon[1], p[2] - recon[2]);

    let outPixel;
    if (err > 12) {
      outPixel = p;
    } else {
      // Swap: green's weight now renders as cream, cream's weight as green,
      // coral's weight stays coral.
      outPixel = [
        CORAL[0] * wr + CREAM[0] * wg + GREEN[0] * wc,
        CORAL[1] * wr + CREAM[1] * wg + GREEN[1] * wc,
        CORAL[2] * wr + CREAM[2] * wg + GREEN[2] * wc,
      ].map((x) => Math.max(0, Math.min(255, Math.round(x))));
    }

    out.data[i] = outPixel[0];
    out.data[i + 1] = outPixel[1];
    out.data[i + 2] = outPixel[2];
    out.data[i + 3] = a;
  }

  await fs.writeFile(DEST, PNG.sync.write(out));
  console.log(`✓ ${path.relative(projectRoot, DEST)} (${png.width}x${png.height})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
