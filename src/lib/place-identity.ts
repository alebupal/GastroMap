/**
 * Extrae la primera URL HTTP(S) de un texto (módulo autocontenido sin imports locales
 * para poder importarse directamente desde Node ESM en tests).
 */
function extractFirstUrl(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/https?:\/\/[^\s<>"]+/i);
  return match ? match[0].replace(/[),.;]+$/, "") : trimmed;
}

/**
 * Normaliza una URL de Google Maps para usarla como clave de deduplicación
 * (elimina parámetros de seguimiento, ?entry=, etc., y unifica a minúsculas).
 */
export function normalizeMapsUrlKey(rawUrl?: string | null): string | null {
  const clean = (rawUrl || "").trim();
  if (!clean) return null;
  const extracted = extractFirstUrl(clean);
  try {
    const parsed = new URL(extracted);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/+$/, "");

    // Conservar solo parámetros relevantes de identificación si existen (cid, q, query, ftid)
    const keepParams = new URLSearchParams();
    for (const key of ["cid", "ftid", "q", "query"]) {
      const val = parsed.searchParams.get(key);
      if (val) keepParams.set(key, val.trim());
    }
    const qs = keepParams.toString();
    const key = `${host}${path}${qs ? `?${qs}` : ""}`.toLowerCase();
    return key.slice(0, 255) || null;
  } catch {
    return null;
  }
}

/**
 * Normaliza el nombre de un establecimiento para comparar duplicados
 * (sin tildes, sin signos de puntuación, sin artículos/prefijos comunes).
 */
export function normalizePlaceName(name?: string | null): string {
  return (name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(el|la|los|las|bar|restaurante|taberna|mes[oó]n|caf[eé]|cafeteria|pizzeria|bodega|casa)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normaliza el nombre de ciudad tomando la parte anterior a la primera coma
 * (por ejemplo `"Colomera, España"` → `"colomera"`).
 */
export function normalizeCityKey(city?: string | null): string {
  const base = (city || "").split(",")[0] || "";
  return base
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normaliza una dirección eliminando acentos, signos y prefijos comunes de vía
 * (`calle`, `c/`, `av.`, `plaza`, etc.) para comparar direcciones equivalentes.
 */
export function normalizeAddressKey(address?: string | null): string {
  return (address || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bc\/\s*/g, " ")
    .replace(/\bp\.?\s*[º°]/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(
      /\b(?:c|cl|calle|av|avda|avenida|pl|plz|plaza|pza|paseo|camino|cno|ctra|carretera|ronda|carrer|rua)\b/g,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
}

const STREET_STOPWORDS = new Set([
  "de",
  "del",
  "la",
  "el",
  "los",
  "las",
  "al",
  "y",
  "en",
  "san",
  "santa",
  "santo",
  "centro",
  "espana",
  "spain",
]);

/**
 * Extrae los tokens significativos del nombre de vía principal de una dirección
 * (descartando código postal, ciudad, números de portal y stopwords comunes).
 */
export function extractStreetTokens(address?: string | null, city?: string | null): string[] {
  const raw = (address || "").trim();
  if (!raw) return [];

  const beforePostal = raw.split(/\b\d{5}\b/)[0]?.trim() || raw;
  const segments = beforePostal
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  let streetSegment = segments[0] || beforePostal;
  // Si el primer segmento es solo un número o bloque corto sin palabras, usar el siguiente
  if (segments.length > 1 && /^[0-9a-zA-Z]{1,5}$/.test(streetSegment.replace(/\s+/g, ""))) {
    const secondNormalized = normalizeAddressKey(segments[1]);
    if (secondNormalized) {
      streetSegment = segments[1];
    }
  }

  const cityTokens = new Set(normalizeCityKey(city).split(" ").filter(Boolean));
  const rawTokens = normalizeAddressKey(streetSegment)
    .split(" ")
    .filter(
      (tok) =>
        tok &&
        !/^\d+[a-z]?$/i.test(tok) &&
        !STREET_STOPWORDS.has(tok) &&
        !cityTokens.has(tok)
    );

  const longTokens = rawTokens.filter((tok) => tok.length >= 3);
  if (longTokens.length > 0) return longTokens;
  return rawTokens.filter((tok) => tok.length >= 2);
}

/**
 * Indica si dos direcciones tienen calles claramente distintas (por ejemplo dos sucursales
 * de la misma franquicia en calles diferentes de la misma ciudad).
 */
export function areAddressesClearlyDifferent(
  addrA?: string | null,
  addrB?: string | null,
  cityA?: string | null,
  cityB?: string | null
): boolean {
  const tokensA = extractStreetTokens(addrA, cityA);
  const tokensB = extractStreetTokens(addrB, cityB);
  if (tokensA.length === 0 || tokensB.length === 0) return false;
  const setB = new Set(tokensB);
  return !tokensA.some((t) => setB.has(t));
}

/**
 * Calcula la distancia en metros entre dos coordenadas (fórmula Haversine).
 */
export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface PlaceIdentityCandidate {
  id: string;
  name: string;
  city?: string | null;
  address?: string | null;
  latitude: number | null;
  longitude: number | null;
  mapsUrlKey?: string | null;
  googleMapsUrl?: string | null;
  googlePlaceId?: string | null;
}

export type DuplicateMatchReason =
  | "google_place_id"
  | "maps_url"
  | "name_and_distance"
  | "name_and_address"
  | "name_and_city";

export function matchPlaceIdentity(
  source: {
    name: string;
    city?: string | null;
    address?: string | null;
    latitude: number | null;
    longitude: number | null;
    mapsUrlKey?: string | null;
    googleMapsUrl?: string | null;
    googlePlaceId?: string | null;
  },
  candidate: PlaceIdentityCandidate
): DuplicateMatchReason | null {
  if (
    source.googlePlaceId &&
    candidate.googlePlaceId &&
    source.googlePlaceId === candidate.googlePlaceId
  ) {
    return "google_place_id";
  }

  const srcUrlKey = source.mapsUrlKey ?? normalizeMapsUrlKey(source.googleMapsUrl);
  const candUrlKey = candidate.mapsUrlKey ?? normalizeMapsUrlKey(candidate.googleMapsUrl);
  if (srcUrlKey && candUrlKey && srcUrlKey === candUrlKey) {
    return "maps_url";
  }

  const srcName = normalizePlaceName(source.name);
  const candName = normalizePlaceName(candidate.name);
  const exactNameMatch = Boolean(srcName && candName && srcName === candName);
  const fuzzyNameMatch = Boolean(
    srcName &&
      candName &&
      (exactNameMatch ||
        (srcName.length >= 5 &&
          candName.length >= 5 &&
          (srcName.includes(candName) || candName.includes(srcName))))
  );

  const differentStreets = areAddressesClearlyDifferent(
    source.address,
    candidate.address,
    source.city,
    candidate.city
  );

  const dist =
    source.latitude != null &&
    source.longitude != null &&
    candidate.latitude != null &&
    candidate.longitude != null
      ? haversineMeters(source.latitude, source.longitude, candidate.latitude, candidate.longitude)
      : null;

  if (fuzzyNameMatch && dist !== null) {
    if (differentStreets) {
      if (dist <= 50) {
        return "name_and_distance";
      }
    } else {
      if (dist <= 150) {
        return "name_and_distance";
      }
      if (exactNameMatch && dist <= 500) {
        return "name_and_distance";
      }
    }
  }

  if (fuzzyNameMatch) {
    const srcAddr = normalizeAddressKey(source.address);
    const candAddr = normalizeAddressKey(candidate.address);
    if (
      srcAddr.length >= 8 &&
      candAddr.length >= 8 &&
      (srcAddr === candAddr ||
        (Math.min(srcAddr.length, candAddr.length) >= 12 &&
          (srcAddr.includes(candAddr) || candAddr.includes(srcAddr))))
    ) {
      return "name_and_address";
    }
  }

  if (exactNameMatch && srcName.length >= 4 && !differentStreets) {
    const srcCity = normalizeCityKey(source.city);
    const candCity = normalizeCityKey(candidate.city);
    if (srcCity && candCity && srcCity === candCity && (dist === null || dist <= 1500)) {
      return "name_and_city";
    }
  }

  return null;
}

export interface DuplicateMatchEntry<T> {
  place: T;
  reason: DuplicateMatchReason;
}

/**
 * Agrupa locales por espacio (grupo o mapa personal del creador) y detecta pares duplicados
 * devolviendo un mapa `placeId -> coincidencias`.
 */
export function findDuplicateGroupsInSpace<
  T extends PlaceIdentityCandidate & { groupId?: string | null; createdById?: string | null },
>(placesList: T[]): Map<string, DuplicateMatchEntry<T>[]> {
  const bySpace = new Map<string, T[]>();
  for (const place of placesList) {
    const spaceKey = place.groupId
      ? `group:${place.groupId}`
      : `personal:${place.createdById || ""}`;
    const bucket = bySpace.get(spaceKey);
    if (bucket) {
      bucket.push(place);
    } else {
      bySpace.set(spaceKey, [place]);
    }
  }

  const matchesById = new Map<string, DuplicateMatchEntry<T>[]>();
  const appendMatch = (id: string, entry: DuplicateMatchEntry<T>) => {
    const existing = matchesById.get(id);
    if (existing) {
      if (!existing.some((e) => e.place.id === entry.place.id)) {
        existing.push(entry);
      }
    } else {
      matchesById.set(id, [entry]);
    }
  };

  for (const bucket of bySpace.values()) {
    for (let i = 0; i < bucket.length; i++) {
      for (let j = i + 1; j < bucket.length; j++) {
        const a = bucket[i];
        const b = bucket[j];
        const reason = matchPlaceIdentity(a, b);
        if (reason) {
          appendMatch(a.id, { place: b, reason });
          appendMatch(b.id, { place: a, reason });
        }
      }
    }
  }

  return matchesById;
}

/**
 * Genera el nombre con sufijo «(copia)», «(copia 2)», etc. evitando colisiones en destino.
 */
export function buildCopyName(baseName: string, existingNames: Set<string>): string {
  const cleanBase = baseName.replace(/\s*\(copia(?:\s+\d+)?\)\s*$/i, "").trim() || baseName;
  const lowerExisting = new Set(Array.from(existingNames, (n) => n.toLowerCase().trim()));
  const first = `${cleanBase} (copia)`;
  if (!lowerExisting.has(first.toLowerCase())) return first;
  let i = 2;
  while (lowerExisting.has(`${cleanBase} (copia ${i})`.toLowerCase())) {
    i++;
  }
  return `${cleanBase} (copia ${i})`;
}
