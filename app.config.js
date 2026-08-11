// Extends app.json with values that must come from the environment rather than
// git. Expo reads app.json first and hands it to this function as `config`.
//
// The Google Maps key is the only one that has to be here: react-native-maps on
// Android renders a blank grey map without a native API key, and app.json is
// static JSON so it cannot read process.env. The key ships inside the APK and is
// therefore not a secret — it is protected by restricting it in Google Cloud to
// this package name + the release signing SHA-1, not by hiding it.
//
// Set EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in .env for local builds and as an EAS
// environment variable for cloud builds (it is already used by
// lib/location-search.ts for the Places lookup).
const mapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";

module.exports = ({ config }) => {
  if (!mapsApiKey && process.env.EAS_BUILD_PROFILE === "production") {
    // Fail the build rather than shipping a store release with a dead map tab.
    throw new Error(
      "EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is not set — a production build would ship a blank map. " +
        "Add it with: eas env:create --environment production --name EXPO_PUBLIC_GOOGLE_MAPS_API_KEY --value <key>",
    );
  }

  return {
    ...config,
    android: {
      ...config.android,
      config: {
        ...config.android?.config,
        googleMaps: { apiKey: mapsApiKey },
      },
    },
  };
};
