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
  | "name_and_city"
  | "same_name"
  | "nearby";

/**
 * Normaliza un nombre conservando todas las palabras (sin tildes ni puntuación)
 * para comparar cadenas o restaurantes cortos donde los prefijos sí distinguen.
 */
function normalizePlainPlaceName(name?: string | null): string {
  return (name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const TRAILING_PREFIX_STOPWORDS = new Set([
  "el",
  "la",
  "los",
  "las",
  "de",
  "del",
  "al",
  "y",
  "e",
  "en",
  "con",
  "the",
  "and",
  "of",
]);

const GENERIC_BRAND_TOKENS = new Set([
  "el",
  "la",
  "los",
  "las",
  "de",
  "del",
  "al",
  "y",
  "e",
  "en",
  "con",
  "the",
  "and",
  "of",
  "bar",
  "restaurante",
  "restaurant",
  "taberna",
  "meson",
  "cafe",
  "cafeteria",
  "coffee",
  "pizzeria",
  "bodega",
  "bodegon",
  "casa",
  "asador",
  "brasa",
  "braseria",
  "tasca",
  "venta",
  "horno",
  "chiringuito",
  "marisqueria",
  "freiduria",
  "cerveceria",
  "heladeria",
  "pasteleria",
  "panaderia",
  "confiteria",
  "churreria",
  "taperia",
  "vinoteca",
  "enoteca",
  "cantina",
  "trattoria",
  "osteria",
  "bistro",
  "grill",
  "kitchen",
  "pub",
  "lounge",
  "club",
  "hotel",
  "hostal",
  "posada",
  "parador",
  "fonda",
  "comedor",
  "cocina",
  "salon",
  "terraza",
  "patio",
  "barra",
  "rincon",
  "esquina",
  "mercado",
  "mercadillo",
  "kiosko",
  "quiosco",
  "puesto",
  "local",
  "sitio",
  "lugar",
  "grupo",
  "espacio",
  "tapas",
  "tapa",
  "pizza",
  "burger",
  "burgers",
  "hamburgueseria",
  "hamburguesa",
  "sushi",
  "ramen",
  "kebab",
  "tacos",
  "taco",
  "taqueria",
  "pollo",
  "carne",
  "carnes",
  "pescado",
  "pescados",
  "marisco",
  "pasta",
  "curry",
  "crepe",
  "creperia",
  "waffles",
  "brunch",
  "dulce",
  "dulces",
  "pan",
  "vino",
  "vinos",
  "cerveza",
  "copas",
  "sabor",
  "sabores",
  "aroma",
  "fuego",
  "humo",
  "tierra",
  "gran",
  "grande",
  "pequeno",
  "pequena",
  "nuevo",
  "nueva",
  "viejo",
  "vieja",
  "antiguo",
  "antigua",
  "buen",
  "buena",
  "mejor",
  "real",
  "bella",
  "bello",
  "don",
  "dona",
  "san",
  "santa",
  "santo",
  "senor",
  "senora",
  "rey",
  "reina",
  "conde",
  "duque",
  "virgen",
  "cristo",
  "plaza",
  "puerto",
  "parque",
  "jardin",
  "mirador",
  "cueva",
  "palacio",
  "cortijo",
  "finca",
  "molino",
  "puerta",
  "fuente",
  "torre",
  "castillo",
  "sol",
  "luna",
  "mar",
  "monte",
  "sierra",
  "valle",
  "rio",
  "vista",
  "campo",
  "playa",
  "costa",
  "paseo",
  "calle",
  "avenida",
  "centro",
  "norte",
  "sur",
  "este",
  "oeste",
  "punto",
]);

/**
 * Extrae el nombre base de marca descartando anotaciones entre paréntesis/corchetes
 * y separadores de sucursal o subtítulo (`|`, `•`, `·`, `/`, ` - `, ` – `, ` — `).
 */
export function extractBrandBaseName(name?: string | null): string {
  const raw = (name || "").trim();
  if (!raw) return "";
  const withoutParens = raw
    .replace(/\s*[\(\[][^\)\]]*[\)\]]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const baseCandidate = withoutParens || raw;
  const beforeSeparator = baseCandidate.split(/\s*(?:[|•·/]|\s[-–—]\s)\s*/)[0]?.trim();
  return beforeSeparator || baseCandidate;
}

/**
 * Indica si dos establecimientos comparten el mismo nombre normalizado o nombre base de marca
 * (útil para detectar sucursales de una misma franquicia/grupo con distintas sedes o subtítulos).
 */
export function hasSameNormalizedPlaceName(
  nameA?: string | null,
  nameB?: string | null
): boolean {
  const baseA = extractBrandBaseName(nameA);
  const baseB = extractBrandBaseName(nameB);

  const normBaseA = normalizePlaceName(baseA);
  const normBaseB = normalizePlaceName(baseB);
  const plainBaseA = normalizePlainPlaceName(baseA);
  const plainBaseB = normalizePlainPlaceName(baseB);

  const fullNormA = normalizePlaceName(nameA);
  const fullNormB = normalizePlaceName(nameB);
  const fullPlainA = normalizePlainPlaceName(nameA);
  const fullPlainB = normalizePlainPlaceName(nameB);

  // Regla 1: Coincidencia exacta tras normalizar el nombre base o el nombre completo
  if (
    (normBaseA.length >= 3 && normBaseB.length >= 3 && normBaseA === normBaseB) ||
    (plainBaseA.length >= 3 && plainBaseB.length >= 3 && plainBaseA === plainBaseB) ||
    (fullNormA.length >= 3 && fullNormB.length >= 3 && fullNormA === fullNormB) ||
    (fullPlainA.length >= 3 && fullPlainB.length >= 3 && fullPlainA === fullPlainB)
  ) {
    return true;
  }

  // Calcular prefijo común inicial sobre los tokens del nombre base
  const tokensA = normBaseA.split(" ").filter(Boolean);
  const tokensB = normBaseB.split(" ").filter(Boolean);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  const prefix: string[] = [];
  const minLen = Math.min(tokensA.length, tokensB.length);
  for (let i = 0; i < minLen; i++) {
    if (tokensA[i] !== tokensB[i]) break;
    prefix.push(tokensA[i]);
  }

  while (prefix.length > 0 && TRAILING_PREFIX_STOPWORDS.has(prefix[prefix.length - 1])) {
    prefix.pop();
  }
  if (prefix.length === 0) return false;

  const distinctiveTokens = prefix.filter((tok) => !GENERIC_BRAND_TOKENS.has(tok));
  if (distinctiveTokens.length === 0) return false;

  const remA = tokensA.length - prefix.length;
  const remB = tokensB.length - prefix.length;

  // Regla 2: Un nombre base es prefijo exacto de marca del otro (ej. "Bar Aliatar" / "Bar Aliatar Caleta")
  if (remA === 0 || remB === 0) {
    const extraTokens = Math.max(remA, remB);
    if (extraTokens > 5) return false;
    if (prefix.length >= 2 && prefix.join(" ").length >= 5) {
      return true;
    }
    if (prefix.length === 1) {
      const shorterBase = remA === 0 ? baseA : baseB;
      const isShortUppercaseAcronym = /^[A-Z0-9]{3,5}$/.test(shorterBase.trim());
      return prefix[0].length >= 5 || isShortUppercaseAcronym;
    }
    return false;
  }

  // Regla 3: Prefijo de marca compartido entre dos sedes con distinto sufijo de zona
  if (remA <= 4 && remB <= 4) {
    if (
      prefix.length >= 2 &&
      prefix.join(" ").length >= 6 &&
      distinctiveTokens.some((tok) => tok.length >= 3)
    ) {
      return true;
    }
    if (prefix.length === 1 && prefix[0].length >= 5) {
      return true;
    }
  }

  return false;
}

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

export type PlaceMatchDismissalKind = "same_name" | "duplicate";

/**
 * Ordena de forma determinista el par de IDs `(idA, idB)` para almacenarlos y compararlos
 * sin depender del orden de los operandos.
 */
export function canonicalPairIds(idA: string, idB: string): [string, string] {
  return idA <= idB ? [idA, idB] : [idB, idA];
}

/**
 * Construye una clave única canónica para identificar un par de locales omitido por tipo.
 */
export function buildDismissalPairKey(
  idA: string,
  idB: string,
  kind: PlaceMatchDismissalKind
): string {
  const [a, b] = canonicalPairIds(idA, idB);
  return `${a}::${b}::${kind}`;
}

/**
 * Agrupa locales por espacio (grupo o mapa personal del creador) y detecta pares duplicados
 * devolviendo un mapa `placeId -> coincidencias`, excluyendo los pares omitidos explícitamente.
 */
export function findDuplicateGroupsInSpace<
  T extends PlaceIdentityCandidate & { groupId?: string | null; createdById?: string | null },
>(placesList: T[], dismissedKeys?: ReadonlySet<string>): Map<string, DuplicateMatchEntry<T>[]> {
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
        if (dismissedKeys?.has(buildDismissalPairKey(a.id, b.id, "duplicate"))) {
          continue;
        }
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
 * Localiza dentro del mismo espacio establecimientos que comparten el mismo nombre
 * normalizado pero no coinciden como duplicado exacto (posibles sucursales a agrupar),
 * excluyendo los pares omitidos explícitamente.
 */
export function findSameNameCandidatesInSpace<
  T extends PlaceIdentityCandidate & { groupId?: string | null; createdById?: string | null },
>(placesList: T[], dismissedKeys?: ReadonlySet<string>): Map<string, DuplicateMatchEntry<T>[]> {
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
        if (dismissedKeys?.has(buildDismissalPairKey(a.id, b.id, "same_name"))) {
          continue;
        }
        if (hasSameNormalizedPlaceName(a.name, b.name) && !matchPlaceIdentity(a, b)) {
          appendMatch(a.id, { place: b, reason: "same_name" });
          appendMatch(b.id, { place: a, reason: "same_name" });
        }
      }
    }
  }

  return matchesById;
}

export interface PlaceLocationIdentity {
  address?: string | null;
  city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string | null;
  mapsUrlKey?: string | null;
  googlePlaceId?: string | null;
}

/**
 * Comprueba si una dirección/ubicación ya existe dentro de las sedes de un local
 * para evitar registrar la misma sucursal por duplicado al agrupar.
 */
export function isLocationAlreadyPresent(
  existing: PlaceLocationIdentity[],
  candidate: PlaceLocationIdentity
): boolean {
  const candUrlKey = candidate.mapsUrlKey ?? normalizeMapsUrlKey(candidate.googleMapsUrl);
  const candAddr = normalizeAddressKey(candidate.address);
  const candCity = normalizeCityKey(candidate.city);

  for (const item of existing) {
    if (
      candidate.googlePlaceId &&
      item.googlePlaceId &&
      candidate.googlePlaceId === item.googlePlaceId
    ) {
      return true;
    }

    const itemUrlKey = item.mapsUrlKey ?? normalizeMapsUrlKey(item.googleMapsUrl);
    if (candUrlKey && itemUrlKey && candUrlKey === itemUrlKey) {
      return true;
    }

    if (
      candidate.latitude != null &&
      candidate.longitude != null &&
      item.latitude != null &&
      item.longitude != null
    ) {
      const dist = haversineMeters(
        candidate.latitude,
        candidate.longitude,
        item.latitude,
        item.longitude
      );
      if (dist <= 40) return true;
    }

    const itemAddr = normalizeAddressKey(item.address);
    const itemCity = normalizeCityKey(item.city);
    if (
      candAddr.length >= 8 &&
      itemAddr.length >= 8 &&
      (candAddr === itemAddr ||
        (Math.min(candAddr.length, itemAddr.length) >= 12 &&
          (candAddr.includes(itemAddr) || itemAddr.includes(candAddr))))
    ) {
      if (!candCity || !itemCity || candCity === itemCity) {
        return true;
      }
    }
  }

  return false;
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
