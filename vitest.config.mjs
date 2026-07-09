import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Stubs native require("*.png") asset imports pulled in by lib/ modules.
    setupFiles: ["./tests/setup.ts"],
  },
});
