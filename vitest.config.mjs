import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Mirror tsconfig's "@/*" → "./*" so tests can import/mock app modules.
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Stubs native require("*.png") asset imports pulled in by lib/ modules.
    setupFiles: ["./tests/setup.ts"],
  },
});
