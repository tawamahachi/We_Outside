import { defineConfig } from "vitest/config";

// Separate config so live-DB probes in scripts/ stay OUT of `npm run test`
// (vitest.config.mjs includes only tests/**, which must remain hermetic).
//   npm run probe:selection
export default defineConfig({
  test: {
    environment: "node",
    include: ["scripts/**/*.probe.ts"],
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 120_000,
    // One scenario at a time — the feed RPC meters per IP (60 pulls / 5 min).
    fileParallelism: false,
  },
});
