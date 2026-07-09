import Module from "node:module";

// Expo/React Native source imports image assets via require("*.png"). Under the
// node test env that hits a native require which tries to parse the binary as JS
// and throws (see lib/restaurants.ts VENUE_LOGO). Vite plugins and vi.mock don't
// intercept this native require, so register loaders on Module._extensions that
// return a harmless stub — letting lib/ modules that reference assets import.
const stub = (module: NodeModule) => {
  module.exports = 1;
};
const extensions = (Module as unknown as {
  _extensions: Record<string, (m: NodeModule, filename: string) => void>;
})._extensions;
for (const ext of [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"]) {
  extensions[ext] = stub;
}
