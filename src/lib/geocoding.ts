import { APP_VERSION } from "./version";
import {
  isFoodResult,
  mergeAndDedupeGeocodingResults,
  searchPlacesPhoton,
  type SearchAddressOptions,
} from "./photon";

export type { SearchAddressOptions };

export interface GeocodingExtraTags {
  cuisine?: string;
  amenity?: string;
  description?: string;
  openingHours?: string;
}

export interface GeocodingResult {
  displayName: string;
  road?: string;
  houseNumber?: string;
  postcode?: string;
  city?: string;
  province?: string;
  country?: string;
  name?: string;
  extratags?: GeocodingExtraTags;
  source?: "photon" | "nominatim";
  latitude: number;
  longitude: number;
}

interface NominatimAddress {
  road?: string;
  pedestrian?: string;
  footway?: string;
  street?: string;
  house_number?: string;
  postcode?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  hamlet?: string;
  suburb?: string;
  province?: string;
  state?: string;
  country?: string;
}

interface NominatimItem {
  display_name: string;
  name?: string;
  address?: NominatimAddress;
  extratags?: unknown;
  lat: string;
  lon: string;
}

function parseExtraTags(raw: unknown): GeocodingExtraTags | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const record = raw as Record<string, unknown>;
  const parsed: GeocodingExtraTags = {
    cuisine: typeof record.cuisine === "string" ? record.cuisine : undefined,
    amenity: typeof record.amenity === "string" ? record.amenity : undefined,
    description:
      typeof record["description:es"] === "string"
        ? record["description:es"]
        : typeof record.description === "string"
        ? record.description
        : undefined,
    openingHours: typeof record.opening_hours === "string" ? record.opening_hours : undefined,
  };
  return Object.values(parsed).some(Boolean) ? parsed : undefined;
}

/**
 * Busca locales, calles y ciudades usando Photon (autocompletado difuso para POIs).
 * Si Photon devuelve menos de 3 locales de hostelería, consulta también Nominatim y
 * combina ambos resultados sin duplicados. Sin API key.
 */
export async function searchAddressWithFallback(
  query: string,
  options?: SearchAddressOptions
): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const limit = options?.limit ?? 8;
  const photonResults = await searchPlacesPhoton(trimmed, options);
  const foodCount = photonResults.filter((r) => isFoodResult(r)).length;
  if (foodCount >= 3) {
    return photonResults.slice(0, limit);
  }

  const nominatimResults = await searchAddressNominatim(trimmed);
  if (nominatimResults.length === 0) {
    return photonResults.slice(0, limit);
  }
  return mergeAndDedupeGeocodingResults(photonResults, nominatimResults, limit, options?.city);
}

/**
 * Busca direcciones y establecimientos a nivel mundial usando la API abierta de Nominatim (OpenStreetMap)
 */
export async function searchAddressNominatim(query: string): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  // Búsqueda mundial sin restricción de país con extratags de OpenStreetMap (cocina, web, tipo)
  const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&extratags=1&limit=6&q=${encodeURIComponent(
    trimmed
  )}`;

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": `GastroMap/${APP_VERSION} (self-hosted gastronomic tracker)`,
        "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(4500),
      next: { revalidate: 3600 }, // Cachear búsquedas idénticas 1 hora
    });

    if (!res.ok) return [];

    const data = await res.json();
    if (!Array.isArray(data)) return [];

    return (data as NominatimItem[]).map((item) => {
      const addr = item.address || {};
      const road = addr.road || addr.pedestrian || addr.footway || addr.street;
      const houseNumber = addr.house_number;
      const city =
        addr.city ||
        addr.town ||
        addr.village ||
        addr.municipality ||
        addr.hamlet ||
        addr.suburb;
      const province = addr.province || addr.state;

      return {
        displayName: item.display_name,
        name: item.name || undefined,
        road: road ? `${road}${houseNumber ? ` ${houseNumber}` : ""}` : undefined,
        houseNumber,
        postcode: addr.postcode,
        city,
        province,
        country: addr.country,
        extratags: parseExtraTags(item.extratags),
        source: "nominatim" as const,
        latitude: parseFloat(item.lat),
        longitude: parseFloat(item.lon),
      };
    });
  } catch (error) {
    console.error("[Geocoding] Error consultando Nominatim OSM:", error);
    return [];
  }
}

/**
 * Geocodificación Inversa: a partir de coordenadas (lat, lng), obtiene
 * la calle, número, municipio/población y provincia reales.
 */
export async function reverseGeocodeNominatim(
  lat: number,
  lng: number
): Promise<GeocodingResult | null> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&extratags=1&lat=${lat}&lon=${lng}`;

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": `GastroMap/${APP_VERSION} (self-hosted gastronomic tracker)`,
        "Accept-Language": "es-ES,es;q=0.9",
      },
      signal: AbortSignal.timeout(4500),
      next: { revalidate: 86400 }, // Las coordenadas no cambian de pueblo: cachear 24h
    });

    if (!res.ok) return null;

    const item = await res.json();
    if (!item || !item.address) return null;

    const addr = item.address;
    const road = addr.road || addr.pedestrian || addr.footway || addr.street;
    const houseNumber = addr.house_number;
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      addr.hamlet ||
      addr.suburb;
    const province = addr.province || addr.state;

    return {
      displayName: item.display_name,
      name: item.name || addr.amenity || addr.restaurant || addr.bar || undefined,
      road: road ? `${road}${houseNumber ? ` ${houseNumber}` : ""}` : undefined,
      houseNumber,
      postcode: addr.postcode,
      city,
      province,
      country: addr.country,
      extratags: parseExtraTags(item.extratags),
      latitude: parseFloat(item.lat),
      longitude: parseFloat(item.lon),
    };
  } catch (error) {
    console.error("[Geocoding] Error en geocodificación inversa OSM:", error);
    return null;
  }
}
