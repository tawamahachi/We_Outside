/**
 * Higgsfield-generated brand media, bundled into the app.
 *
 * - hero.mp4  : looping cinematic night-out montage (home hero)
 * - hero.png  : poster / web + reduced-motion fallback for the hero
 * - food-*    : floating 3D-render dishes for the "craving" rail
 * - appIcon*  : the "wo" pin/heart+sparkle mark — same source used to
 *               generate the native app icon + PWA icon sets. Use via
 *               `BrandMark` rather than requiring these directly.
 */
export const brandMedia = {
  heroVideo: require("../assets/brand/hero.mp4"),
  heroImage: require("../assets/brand/hero.png"),
  appIcon: require("../assets/brand/app-icon-source.png"),
  appIconPortal: require("../assets/brand/app-icon-source-portal.png"),
  food: {
    burgers: require("../assets/brand/food-burger.png"),
    pizza: require("../assets/brand/food-pizza.png"),
    coffee: require("../assets/brand/food-coffee.png"),
    steak: require("../assets/brand/food-steak.png"),
    chicken: require("../assets/brand/food-chicken.png"),
    sushi: require("../assets/brand/food-sushi.png"),
    pasta: require("../assets/brand/food-pasta.png"),
    wraps: require("../assets/brand/food-wraps.png"),
    salads: require("../assets/brand/food-salads.png"),
    noodles: require("../assets/brand/food-noodles.png"),
    desserts: require("../assets/brand/food-desserts.png"),
    traditional: require("../assets/brand/food-traditional.png"),
  } as Record<string, number>,
};
