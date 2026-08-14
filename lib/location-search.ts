import { DEFAULT_MAP_REGION } from "./location-config";

export interface LocationSearchResult {
  id: string;
  address: string;
  latitude: number;
  longitude: number;
  provider: "google" | "photon" | "osm";
}

/**
 * Photon feature properties we care about. Photon is Komoot's OSM geocoder and
 * is the one in this file built for TYPE-AHEAD — Nominatim's usage policy
 * explicitly forbids autocomplete, so it stays the fallback for whole-address
 * lookups and reverse geocoding only.
 */
export interface PhotonProperties {
  name?: string;
  housenumber?: string;
  street?: string;
  district?: string;
  city?: string;
  state?: string;
  country?: string;
}

/**
 * "12" + "Samora Machel Ave" + "Harare" -> "12 Samora Machel Ave, Harare".
 * Photon returns the street in `street` only when a housenumber is present;
 * otherwise the street itself is the `name`. Duplicate parts are dropped
 * because Photon repeats the city as `name` for city-level hits.
 */
export function photonLabel(props: PhotonProperties): string {
  const line = [props.housenumber, props.street ?? props.name]
    .filter(Boolean)
    .join(" ");

  const parts = [line, props.district, props.city, props.state, props.country]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean);

  return parts.filter((part, i) => parts.indexOf(part) === i).join(", ");
}

function getGoogleMapsApiKey(): string | null {
  const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
  return apiKey ? apiKey : null;
}

async function searchGoogleLocations(
  query: string,
  signal?: AbortSignal,
): Promise<LocationSearchResult[] | null> {
  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) return null;

  const params = new URLSearchParams({
    address: query,
    key: apiKey,
    language: "en",
  });

  const response = await fetch(
    `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`,
    { signal },
  );

  if (!response.ok) {
    throw new Error(`Google geocode failed with ${response.status}.`);
  }

  const json = await response.json();
  if (!Array.isArray(json.results)) {
    return [];
  }

  return json.results.slice(0, 6).flatMap((result: any) => {
    const latitude = Number(result?.geometry?.location?.lat);
    const longitude = Number(result?.geometry?.location?.lng);
    const address = String(result?.formatted_address ?? "").trim();

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !address) {
      return [];
    }

    return [
      {
        id: String(result?.place_id ?? `${latitude},${longitude}`),
        address,
        latitude,
        longitude,
        provider: "google" as const,
      },
    ];
  });
}

async function searchOsmLocations(
  query: string,
  signal?: AbortSignal,
): Promise<LocationSearchResult[]> {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=6&addressdetails=1`,
    {
      headers: {
        "Accept-Language": "en",
        "User-Agent": "we-outside-admin/1.0",
      },
      signal,
    },
  );

  if (!response.ok) return [];

  const json = await response.json();
  if (!Array.isArray(json)) return [];

  return json.flatMap((result: any) => {
    const latitude = Number(result?.lat);
    const longitude = Number(result?.lon);
    const address = String(result?.display_name ?? "").trim();

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !address) {
      return [];
    }

    return [
      {
        id: String(result?.place_id ?? `${latitude},${longitude}`),
        address,
        latitude,
        longitude,
        provider: "osm" as const,
      },
    ];
  });
}

/**
 * ponytail: bbox is Zimbabwe (lon 25.2..33.1, lat -22.5..-15.6) — every venue
 * we onboard is in-country, and it kills the Samora Machel streets in
 * Mozambique/South Africa that otherwise crowd the list. Widen it if we expand.
 */
async function searchPhotonLocations(
  query: string,
  signal?: AbortSignal,
): Promise<LocationSearchResult[]> {
  const params = new URLSearchParams({
    q: query,
    limit: "6",
    lang: "en",
    bbox: "25.2,-22.5,33.1,-15.6",
    lat: String(DEFAULT_MAP_REGION.latitude),
    lon: String(DEFAULT_MAP_REGION.longitude),
  });

  const response = await fetch(
    `https://photon.komoot.io/api/?${params.toString()}`,
    { signal },
  );

  if (!response.ok) return [];

  const json = await response.json();
  if (!Array.isArray(json?.features)) return [];

  return json.features.flatMap((feature: any) => {
    const [longitude, latitude] = feature?.geometry?.coordinates ?? [];
    const address = photonLabel(feature?.properties ?? {});

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !address) {
      return [];
    }

    return [
      {
        id: String(feature?.properties?.osm_id ?? `${latitude},${longitude}`),
        address,
        latitude: Number(latitude),
        longitude: Number(longitude),
        provider: "photon" as const,
      },
    ];
  });
}

async function reverseGoogleGeocode(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<string | null> {
  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) return null;

  const params = new URLSearchParams({
    latlng: `${latitude},${longitude}`,
    key: apiKey,
    language: "en",
  });

  const response = await fetch(
    `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`,
    { signal },
  );

  if (!response.ok) return null;

  const json = await response.json();
  const address = String(json?.results?.[0]?.formatted_address ?? "").trim();
  return address || null;
}

async function reverseOsmGeocode(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<string | null> {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
    {
      headers: {
        "Accept-Language": "en",
        "User-Agent": "we-outside-admin/1.0",
      },
      signal,
    },
  );

  if (!response.ok) return null;

  const json = await response.json();
  const address = String(json?.display_name ?? "").trim();
  return address || null;
}

export async function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<LocationSearchResult[]> {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) return [];

  try {
    const googleResults = await searchGoogleLocations(trimmedQuery, signal);
    if (googleResults && googleResults.length > 0) return googleResults;
  } catch {
    // Fall back to OSM when Google is unavailable or not configured.
  }

  try {
    const photonResults = await searchPhotonLocations(trimmedQuery, signal);
    if (photonResults.length > 0) return photonResults;
  } catch {
    // Fall back to Nominatim when Photon is down.
  }

  try {
    return await searchOsmLocations(trimmedQuery, signal);
  } catch {
    return [];
  }
}

export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<string> {
  try {
    const googleAddress = await reverseGoogleGeocode(
      latitude,
      longitude,
      signal,
    );
    if (googleAddress) return googleAddress;
  } catch {
    // Fall back to OSM reverse geocoding.
  }

  try {
    const osmAddress = await reverseOsmGeocode(latitude, longitude, signal);
    if (osmAddress) return osmAddress;
  } catch {
    // Ignore and return coordinates below.
  }

  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}
