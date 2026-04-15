export interface LocationSearchResult {
  id: string;
  address: string;
  latitude: number;
  longitude: number;
  provider: "google" | "osm";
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
