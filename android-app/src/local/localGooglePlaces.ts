import { readLocalKv, removeLocalKv, writeLocalKv } from "./localSqlite";

const LOCAL_GOOGLE_PLACES_KEY = "gastromap_local_v2_google_places_key";
const LOCAL_GOOGLE_PLACES_USAGE_KEY = "gastromap_local_v2_google_places_usage";
const LOCAL_GOOGLE_PLACES_LIMIT_KEY = "gastromap_local_v2_google_places_limit";
const LOCAL_GOOGLE_PLACES_CACHE_KEY = "gastromap_local_v2_google_places_cache";

export interface LocalGooglePlacesUsage {
  monthKey: string;
  used: number;
  cachedHits: number;
  limit: number;
}

function getMonthKey(date: Date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function getLocalGooglePlacesLimit(): number {
  const raw = Number(readLocalKv(LOCAL_GOOGLE_PLACES_LIMIT_KEY));
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 900;
}

export function saveLocalGooglePlacesLimit(limit: number): number {
  const safe = Number.isFinite(limit) && limit >= 1 ? Math.floor(Math.min(limit, 100_000)) : 900;
  writeLocalKv(LOCAL_GOOGLE_PLACES_LIMIT_KEY, String(safe));
  return safe;
}

export function getLocalGooglePlacesUsage(): LocalGooglePlacesUsage {
  const currentMonth = getMonthKey();
  const limit = getLocalGooglePlacesLimit();
  const raw = readLocalKv(LOCAL_GOOGLE_PLACES_USAGE_KEY);
  if (!raw) return { monthKey: currentMonth, used: 0, cachedHits: 0, limit };
  try {
    const parsed = JSON.parse(raw) as Partial<LocalGooglePlacesUsage>;
    const sameMonth = parsed.monthKey === currentMonth;
    return {
      monthKey: currentMonth,
      used: sameMonth && Number.isFinite(Number(parsed.used)) ? Math.max(0, Math.floor(Number(parsed.used))) : 0,
      cachedHits:
        sameMonth && Number.isFinite(Number(parsed.cachedHits))
          ? Math.max(0, Math.floor(Number(parsed.cachedHits)))
          : 0,
      limit,
    };
  } catch {
    return { monthKey: currentMonth, used: 0, cachedHits: 0, limit };
  }
}

function recordGooglePlacesUsage(kind: "api" | "cache"): void {
  const current = getLocalGooglePlacesUsage();
  const next = {
    monthKey: current.monthKey,
    used: current.used + (kind === "api" ? 1 : 0),
    cachedHits: current.cachedHits + (kind === "cache" ? 1 : 0),
  };
  writeLocalKv(LOCAL_GOOGLE_PLACES_USAGE_KEY, JSON.stringify(next));
}

export function resetLocalGooglePlacesUsage(): LocalGooglePlacesUsage {
  const empty = { monthKey: getMonthKey(), used: 0, cachedHits: 0, limit: getLocalGooglePlacesLimit() };
  writeLocalKv(LOCAL_GOOGLE_PLACES_USAGE_KEY, JSON.stringify({ monthKey: empty.monthKey, used: 0, cachedHits: 0 }));
  return empty;
}

function readPlaceCache(): Record<string, LocalGooglePlaceResult> {
  const raw = readLocalKv(LOCAL_GOOGLE_PLACES_CACHE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, LocalGooglePlaceResult>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function savePlaceCache(cache: Record<string, LocalGooglePlaceResult>): void {
  const keys = Object.keys(cache);
  if (keys.length > 150) {
    for (const k of keys.slice(0, keys.length - 150)) {
      delete cache[k];
    }
  }
  writeLocalKv(LOCAL_GOOGLE_PLACES_CACHE_KEY, JSON.stringify(cache));
}

export function getLocalGooglePlacesKey(): string {
  return (readLocalKv(LOCAL_GOOGLE_PLACES_KEY) ?? "").trim();
}

export function saveLocalGooglePlacesKey(apiKey: string): void {
  const clean = apiKey.trim();
  if (!clean) {
    removeLocalKv(LOCAL_GOOGLE_PLACES_KEY);
    return;
  }
  writeLocalKv(LOCAL_GOOGLE_PLACES_KEY, clean);
}

export function clearLocalGooglePlacesKey(): void {
  removeLocalKv(LOCAL_GOOGLE_PLACES_KEY);
}

export function maskLocalGooglePlacesKey(apiKey: string): string | null {
  const clean = apiKey.trim();
  if (!clean) return null;
  if (clean.length <= 6) return "••••";
  return `••••••••${clean.slice(-4)}`;
}

export interface LocalGooglePlaceResult {
  placeId: string | null;
  name: string | null;
  formattedAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  priceRange: "€" | "€€" | "€€€" | "€€€€" | null;
  description: string | null;
  googleMapsUri: string | null;
}

function mapPriceLevel(raw: string | undefined): "€" | "€€" | "€€€" | "€€€€" | null {
  switch (raw) {
    case "PRICE_LEVEL_INEXPENSIVE":
      return "€";
    case "PRICE_LEVEL_MODERATE":
      return "€€";
    case "PRICE_LEVEL_EXPENSIVE":
      return "€€€";
    case "PRICE_LEVEL_VERY_EXPENSIVE":
      return "€€€€";
    default:
      return null;
  }
}

export async function searchLocalGooglePlaceNew(
  textQuery: string,
  biasCoords?: { lat: number; lng: number } | null,
  overrideKey?: string
): Promise<{ place?: LocalGooglePlaceResult; quotaExceeded?: boolean; error?: string }> {
  const apiKey = (overrideKey ?? getLocalGooglePlacesKey()).trim();
  if (!apiKey) return { error: "Missing Google Places API key" };
  const query = textQuery.trim();
  if (!query) return { error: "Empty query" };

  // Solo usar caché y límite mensual en llamadas reales (no al probar una clave nueva)
  const isRealLookup = !overrideKey;
  const cacheKey = query.toLowerCase();
  if (isRealLookup) {
    const cache = readPlaceCache();
    if (cache[cacheKey]) {
      recordGooglePlacesUsage("cache");
      return { place: cache[cacheKey] };
    }
    const usage = getLocalGooglePlacesUsage();
    if (usage.used >= usage.limit) {
      return { quotaExceeded: true, error: `Límite mensual alcanzado (${usage.used}/${usage.limit})` };
    }
  }

  const body: Record<string, unknown> = {
    textQuery: query,
    maxResultCount: 1,
  };
  if (biasCoords && Number.isFinite(biasCoords.lat) && Number.isFinite(biasCoords.lng)) {
    body.locationBias = {
      circle: {
        center: { latitude: biasCoords.lat, longitude: biasCoords.lng },
        radius: 5000,
      },
    };
  }

  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.formattedAddress,places.location,places.priceLevel,places.editorialSummary,places.googleMapsUri",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (isRealLookup) {
      recordGooglePlacesUsage("api");
    }
    if (res.status === 429) {
      return { quotaExceeded: true, error: "Google Places quota exceeded (429)" };
    }
    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      const detail = errBody?.error?.message?.slice(0, 140);
      return { error: detail ? `Google ${res.status}: ${detail}` : `Google HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      places?: Array<{
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
        priceLevel?: string;
        editorialSummary?: { text?: string };
        googleMapsUri?: string;
      }>;
    };
    const p = data.places?.[0];
    if (!p) return { error: "No results found" };
    const result: LocalGooglePlaceResult = {
      placeId: p.id ?? null,
      name: p.displayName?.text ?? null,
      formattedAddress: p.formattedAddress ?? null,
      latitude: typeof p.location?.latitude === "number" ? p.location.latitude : null,
      longitude: typeof p.location?.longitude === "number" ? p.location.longitude : null,
      priceRange: mapPriceLevel(p.priceLevel),
      description: p.editorialSummary?.text ?? null,
      googleMapsUri: p.googleMapsUri ?? null,
    };
    if (isRealLookup) {
      const cache = readPlaceCache();
      cache[cacheKey] = result;
      savePlaceCache(cache);
    }
    return { place: result };
  } catch (err) {
    return {
      error: err instanceof Error && err.name === "AbortError" ? "Timeout" : "Connection failed",
    };
  }
}

export async function testLocalGooglePlacesKey(
  overrideKey?: string
): Promise<{ ok?: boolean; latencyMs?: number; error?: string }> {
  const start = Date.now();
  const res = await searchLocalGooglePlaceNew("Madrid, España", null, overrideKey);
  const latencyMs = Date.now() - start;
  if (res.error || !res.place) {
    return { error: res.error || "Connection failed" };
  }
  return { ok: true, latencyMs };
}
