export const DEFAULT_CITY_NAME =
  process.env.EXPO_PUBLIC_DEFAULT_CITY_NAME?.trim() || "Harare";

// Cities we operate in — single source for admin city pickers + list filters.
// ponytail: fixed list (matches restaurants.city DB default 'Harare'); add one when we expand.
export const CITIES = ["Harare", "Bulawayo", "Gweru", "Mutare", "Victoria Falls"];
export const DEFAULT_CITY = "Harare"; // matches the restaurants.city DB column default

const hasConfiguredDefaultCoordinates = Boolean(
  process.env.EXPO_PUBLIC_DEFAULT_CITY_LAT &&
  process.env.EXPO_PUBLIC_DEFAULT_CITY_LNG,
);

function parseCoordinate(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const DEFAULT_MAP_REGION = {
  latitude: parseCoordinate(process.env.EXPO_PUBLIC_DEFAULT_CITY_LAT, -17.8292),
  longitude: parseCoordinate(process.env.EXPO_PUBLIC_DEFAULT_CITY_LNG, 31.0522),
  latitudeDelta: 0.1,
  longitudeDelta: 0.1,
};

if (!hasConfiguredDefaultCoordinates) {
  console.warn(
    "[location-config] EXPO_PUBLIC_DEFAULT_CITY_LAT/LNG are missing. Falling back to Harare defaults.",
  );
}

export function hasValidCoordinates(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): latitude is number {
  return Number.isFinite(latitude) && Number.isFinite(longitude);
}
