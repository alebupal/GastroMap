import type { GeocodingResult } from "./geocoding";

export interface SearchAddressOptions {
  lat?: number;
  lng?: number;
  city?: string;
  country?: string;
  lang?: "es" | "en";
  limit?: number;
}

export const FOOD_AMENITIES = new Set([
  "restaurant",
  "bar",
  "cafe",
  "pub",
  "fast_food",
  "bakery",
  "ice_cream",
  "biergarten",
  "food_court",
  "confectionery",
  "pastry",
]);

interface PhotonFeatureProperties {
  name?: string;
  street?: string;
  housenumber?: string;
  postcode?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state?: string;
  country?: string;
  district?: string;
  osm_key?: string;
  osm_value?: string;
  cuisine?: string;
  type?: string;
}

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: PhotonFeatureProperties;
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 100;
const photonCache = new Map<string, { expiresAt: number; results: GeocodingResult[] }>();

function buildCacheKey(query: string, options?: SearchAddressOptions): string {
  const latKey = Number.isFinite(options?.lat) ? options!.lat!.toFixed(2) : "";
  const lngKey = Number.isFinite(options?.lng) ? options!.lng!.toFixed(2) : "";
  const langKey = options?.lang ?? "es";
  return `${langKey}|${latKey}|${lngKey}|${query.trim().toLowerCase()}`;
}

function getCached(key: string): GeocodingResult[] | null {
  const entry = photonCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    photonCache.delete(key);
    return null;
  }
  return entry.results;
}

function setCached(key: string, results: GeocodingResult[]): void {
  if (photonCache.size >= CACHE_MAX_ENTRIES) {
    const oldest = photonCache.keys().next().value;
    if (oldest) photonCache.delete(oldest);
  }
  photonCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, results });
}

export function isFoodResult(result: GeocodingResult): boolean {
  const amenity = result.extratags?.amenity?.toLowerCase();
  return Boolean(amenity && FOOD_AMENITIES.has(amenity));
}

function getFoodRank(result: GeocodingResult): number {
  if (isFoodResult(result)) return 0;
  if (result.road) return 1;
  return 2;
}

function approxDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * 111_320;
  const dLng = (lng2 - lng1) * 111_320 * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  return Math.hypot(dLat, dLng);
}

function normLabel(value: string | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function matchesPreferredCity(result: GeocodingResult, preferredCity?: string): boolean {
  const pref = normLabel(preferredCity?.split(",")[0]);
  if (!pref || pref.length < 2) return false;
  const rCity = normLabel(result.city);
  const rProv = normLabel(result.province);
  return Boolean((rCity && (rCity === pref || rCity.includes(pref) || pref.includes(rCity))) || (rProv && rProv === pref));
}

/**
 * Combina resultados de Photon y Nominatim sin duplicados (mismo nombre a <60m o mismas coords a <30m),
 * manteniendo los locales de hostelería y la ciudad preferida primero.
 */
export function mergeAndDedupeGeocodingResults(
  primary: GeocodingResult[],
  secondary: GeocodingResult[],
  limit = 8,
  preferredCity?: string
): GeocodingResult[] {
  const merged: GeocodingResult[] = [];
  for (const candidate of [...primary, ...secondary]) {
    const cName = normLabel(candidate.name || candidate.road || candidate.displayName.split(",")[0]);
    const isDup = merged.some((existing) => {
      const dist = approxDistanceMeters(
        existing.latitude,
        existing.longitude,
        candidate.latitude,
        candidate.longitude
      );
      if (dist < 30) return true;
      const eName = normLabel(existing.name || existing.road || existing.displayName.split(",")[0]);
      return Boolean(cName && eName && cName === eName && dist < 60);
    });
    if (!isDup) {
      merged.push(candidate);
    }
  }

  return merged
    .map((item, idx) => ({
      item,
      idx,
      rank: getFoodRank(item),
      cityMatch: matchesPreferredCity(item, preferredCity) ? 0 : 1,
    }))
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.cityMatch !== b.cityMatch) return a.cityMatch - b.cityMatch;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item)
    .slice(0, Math.max(1, limit));
}

/**
 * Búsqueda difusa de restaurantes, bares, calles y ciudades mediante Photon (Komoot / OpenStreetMap).
 * No requiere API key y prioriza locales de hostelería (amenity).
 */
export async function searchPlacesPhoton(
  query: string,
  options?: SearchAddressOptions
): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const cacheKey = buildCacheKey(trimmed, options);
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const limit = Math.max(1, Math.min(12, options?.limit ?? 8));
  const lang = options?.lang === "en" ? "en" : "default";
  const params = new URLSearchParams({
    q: trimmed,
    limit: String(limit),
  });
  if (lang !== "default") {
    params.set("lang", lang);
  } else {
    params.set("lang", "es");
  }
  if (
    typeof options?.lat === "number" &&
    typeof options?.lng === "number" &&
    Number.isFinite(options.lat) &&
    Number.isFinite(options.lng) &&
    options.lat >= -90 &&
    options.lat <= 90 &&
    options.lng >= -180 &&
    options.lng <= 180
  ) {
    params.set("lat", options.lat.toFixed(5));
    params.set("lon", options.lng.toFixed(5));
  }

  try {
    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as PhotonResponse;
    if (!Array.isArray(data.features)) return [];

    const mapped: GeocodingResult[] = [];
    for (const feature of data.features) {
      const coords = feature.geometry?.coordinates;
      const props = feature.properties;
      if (!coords || coords.length < 2 || !props) continue;
      const [lon, lat] = coords;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const road = props.street
        ? `${props.street}${props.housenumber ? ` ${props.housenumber}` : ""}`
        : undefined;
      const city =
        props.city ||
        props.town ||
        props.village ||
        props.municipality ||
        props.district;
      const province = props.county || props.state;
      const country = props.country;
      const isAmenity = props.osm_key === "amenity" && Boolean(props.osm_value);
      const hasCuisine = typeof props.cuisine === "string" && props.cuisine.trim().length > 0;
      const displayParts = [
        props.name,
        road,
        city,
        province && province !== city ? province : undefined,
        country,
      ].filter((part): part is string => Boolean(part && part.trim()));

      mapped.push({
        displayName: Array.from(new Set(displayParts)).join(", "),
        name: props.name || undefined,
        road,
        houseNumber: props.housenumber,
        postcode: props.postcode,
        city,
        province,
        country,
        extratags:
          isAmenity || hasCuisine
            ? {
                ...(isAmenity ? { amenity: props.osm_value } : {}),
                ...(hasCuisine ? { cuisine: props.cuisine!.trim() } : {}),
              }
            : undefined,
        source: "photon",
        latitude: lat,
        longitude: lon,
      });
    }

    // Priorizar locales de comida/bebida y coincidencias de ciudad manteniendo la relevancia original
    const ranked = mapped
      .map((item, idx) => ({
        item,
        idx,
        rank: getFoodRank(item),
        cityMatch: matchesPreferredCity(item, options?.city) ? 0 : 1,
      }))
      .sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank;
        if (a.cityMatch !== b.cityMatch) return a.cityMatch - b.cityMatch;
        return a.idx - b.idx;
      })
      .map((entry) => entry.item)
      .slice(0, limit);

    setCached(cacheKey, ranked);
    return ranked;
  } catch {
    return [];
  }
}
