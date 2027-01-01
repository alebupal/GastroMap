import type {
  PlaceWithDetails,
  CommunityUserSummary,
  CopyConflictPreview,
  CopyTargetSpaceOption,
  CrossSpaceMatch,
  DismissedPlaceMatch,
  DuplicateConflictInfo,
  PotentialDuplicate,
  TrashPlaceItem,
} from "../../../../src/lib/actions/places";
import { extractFirstUrl, looksLikeStreetAddress } from "../../../../src/lib/maps";
import { parseCityCountry } from "../../../../src/lib/location";
import { navigateAndroidRoute } from "../next/link";
import {
  getLocalOccasions,
  getLocalPlaces,
  getLocalQuickNotes,
  getLocalTags,
  getLocalTrash,
  newLocalId,
  saveLocalPlaces,
  saveLocalQuickNotes,
  saveLocalTags,
  saveLocalTrash,
} from "../../local/localStore";

export type {
  PlaceWithDetails,
  CommunityUserSummary,
  CopyConflictPreview,
  CopyTargetSpaceOption,
  CrossSpaceMatch,
  DismissedPlaceMatch,
  DuplicateConflictInfo,
  PotentialDuplicate,
  TrashPlaceItem,
};

function parseFormArray(formData: FormData, key: string): string[] {
  const all = formData.getAll(key).map((v) => String(v).trim()).filter(Boolean);
  if (all.length === 1 && all[0].startsWith("[")) {
    try {
      const parsed = JSON.parse(all[0]);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      /* Ignorar */
    }
  }
  return all;
}

function resolveOccasionsByIds(ids: string[]): string[] {
  const all = getLocalOccasions();
  const resolved: string[] = [];
  for (const id of ids) {
    const found = all.find((o) => o.id === id || o.name === id);
    if (found && !resolved.includes(found.id)) {
      resolved.push(found.id);
    }
  }
  return resolved;
}

function resolveTagsByNamesOrIds(namesOrIds: string[]): string[] {
  const existing = getLocalTags();
  const nextTags = [...existing];
  const resolved: string[] = [];
  for (const raw of namesOrIds) {
    const clean = raw.trim().replace(/^#/, "");
    if (!clean) continue;
    let found = nextTags.find(
      (t) => t.id === clean || t.name.toLowerCase() === clean.toLowerCase()
    );
    if (!found) {
      found = { id: newLocalId(), name: clean };
      nextTags.push(found);
    }
    if (!resolved.includes(found.name)) {
      resolved.push(found.name);
    }
  }
  saveLocalTags(nextTags);
  return resolved;
}

function extractCoordsFromText(text: string): { lat: number; lng: number } | null {
  const pinMatch = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  const urlMatch = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const qMatch = text.match(/[?&](?:q|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const rawMatch = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  const match = pinMatch || urlMatch || qMatch || rawMatch;
  if (!match) return null;
  const lat = parseFloat(match[1]);
  const lng = parseFloat(match[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

function extractPlaceNameFromMapsUrl(url: string): string | null {
  const m = url.match(/\/maps\/place\/([^/@?]+)/i);
  if (!m?.[1]) return null;
  try {
    const decoded = decodeURIComponent(m[1].replace(/\+/g, " ")).trim();
    if (!decoded || /^-?\d+(?:\.\d+)?,\s*-?\d+(?:\.\d+)?$/.test(decoded)) return null;
    return decoded;
  } catch {
    return null;
  }
}

function unwrapGoogleConsentUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (/^consent\.google\./i.test(parsed.hostname)) {
      const cont = parsed.searchParams.get("continue");
      if (cont && /^https?:\/\//i.test(cont)) {
        return cont;
      }
    }
  } catch {
    /* Ignorar URL malformada */
  }
  return url;
}

function isGenericGoogleTitle(title: string | null): boolean {
  if (!title) return true;
  return /^(google maps|antes de ir a google|before you continue|consent)$/i.test(title.trim());
}

function extractMetaContent(html: string, propertyName: string): string | null {
  const regexForward = new RegExp(
    `<meta[^>]+(?:property|name)=["']${propertyName}["'][^>]+content=["']([^"']+)["']`,
    "i"
  );
  const regexReverse = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${propertyName}["']`,
    "i"
  );
  const m = html.match(regexForward) || html.match(regexReverse);
  if (!m?.[1]) return null;
  const ENTITY_MAP: Record<string, string> = {
    "&amp;": "&",
    "&quot;": '"',
    "&#39;": "'",
    "&lt;": "<",
    "&gt;": ">",
  };
  const cleaned = m[1]
    .replace(/&(amp|quot|#39|lt|gt);/g, (ent) => ENTITY_MAP[ent] ?? ent)
    .replace(/\s*[-·|]\s*Google Maps\s*$/i, "")
    .trim();
  return isGenericGoogleTitle(cleaned) ? null : cleaned;
}

function splitNameAndAddress(
  rawTitle: string | null,
  existingAddress: string | null
): { name: string | null; address: string | null } {
  if (!rawTitle) return { name: null, address: existingAddress };
  const clean = rawTitle.trim();
  if (!clean) return { name: null, address: existingAddress };

  if (clean.includes(" · ")) {
    const parts = clean.split(" · ").map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const first = parts[0];
      const rest = parts.slice(1).join(" · ");
      if (!looksLikeStreetAddress(first)) {
        return { name: first, address: existingAddress || rest };
      }
      return { name: null, address: existingAddress || clean };
    }
  }

  const commaParts = clean.split(",").map((s) => s.trim()).filter(Boolean);
  if (commaParts.length >= 2 && (/\b\d{4,5}\b/.test(clean) || commaParts.length >= 3)) {
    const first = commaParts[0];
    const rest = commaParts.slice(1).join(", ");
    if (!looksLikeStreetAddress(first)) {
      return { name: first, address: existingAddress || rest };
    }
    return { name: null, address: existingAddress || clean };
  }

  if (looksLikeStreetAddress(clean)) {
    return { name: null, address: existingAddress || clean };
  }

  return { name: clean, address: existingAddress };
}

function suggestOccasionIdsFromText(text: string): string[] {
  const norm = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!norm.trim()) return [];

  const validIds = new Set(getLocalOccasions().map((o) => o.id));
  const rules: Array<{ id: string; pattern: RegExp }> = [
    {
      id: "desayuno",
      pattern: /\b(desayun\w*|brunch|panaderia|bakery|obrador|churreria|pasteleria|croissant|tostada)\b/,
    },
    {
      id: "cafe",
      pattern: /\b(cafe\w*|coffee|specialty|teteria|heladeria|gelato|creperia|merienda)\b/,
    },
    {
      id: "tapear",
      pattern: /\b(tapas?|tapear|pintxos?|pinchos?|taberna|tasca|bodega|vermut\w*|raciones?)\b/,
    },
    {
      id: "copas",
      pattern: /\b(coctel\w*|cocktails?|pub|copas|vinoteca|wine\s*bar|cerveceria|brewery|rooftop|gin)\b/,
    },
    {
      id: "informal",
      pattern: /\b(burger|hamburgues\w*|pizz\w*|kebab|kebap|tacos?|mexican\w*|ramen|noodles?|poke|bocata\w*|bocadillo\w*|sandwich\w*|street\s*food)\b/,
    },
    {
      id: "grupos",
      pattern: /\b(arroceria|chiringuito|sidreria|buffet)\b/,
    },
    {
      id: "comer",
      pattern: /\b(restaurante|asador|brasa|parrilla|marisqueria|trattoria|osteria|sushi|japon\w*|bistro|meson|freiduria|abaceria)\b/,
    },
  ];

  const matched: string[] = [];
  for (const rule of rules) {
    if (validIds.has(rule.id) && rule.pattern.test(norm) && !matched.includes(rule.id)) {
      matched.push(rule.id);
    }
  }
  return matched.slice(0, 3);
}

export async function parseUrlAction(rawUrl: string) {
  const trimmed = (rawUrl || "").trim();
  const extractedUrl = extractFirstUrl(trimmed);
  const httpUrl = /^https?:\/\//i.test(extractedUrl) ? extractedUrl : null;

  let resolvedUrl = httpUrl ? unwrapGoogleConsentUrl(httpUrl) : null;
  let coords = extractCoordsFromText(trimmed);
  let rawName = resolvedUrl ? extractPlaceNameFromMapsUrl(resolvedUrl) : null;
  let address: string | null = null;
  let locationDetails: {
    city?: string | null;
    country?: string | null;
    road?: string | null;
    postcode?: string | null;
  } | null = null;

  if (resolvedUrl && (!coords || !rawName)) {
    try {
      const capHttp = (window as unknown as {
        Capacitor?: {
          Plugins?: {
            CapacitorHttp?: {
              get?: (opts: {
                url: string;
                headers?: Record<string, string>;
              }) => Promise<{
                url?: string;
                status?: number;
                headers?: Record<string, string>;
                data?: unknown;
              }>;
            };
          };
        };
      }).Capacitor?.Plugins?.CapacitorHttp;

      if (capHttp?.get) {
        const headers = {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
          "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
          Cookie:
            "SOCS=CAESHAgBEhJnd3NfMjAyMzA4MTAtMF9SQ0EaAmVzIAEaBgiA_LyaBg; CONSENT=YES+cb.20210328-17-p0.es+FX+999",
        };
        let res = await capHttp.get({ url: resolvedUrl, headers });
        const headerLocation =
          res?.headers?.location || res?.headers?.Location || "";
        const nextCandidate =
          res?.url && /^https?:\/\//i.test(res.url)
            ? res.url
            : headerLocation && /^https?:\/\//i.test(headerLocation)
              ? headerLocation
              : "";
        if (nextCandidate) {
          const unwrapped = unwrapGoogleConsentUrl(nextCandidate);
          const wasConsent = unwrapped !== nextCandidate;
          resolvedUrl = unwrapped;
          if (wasConsent) {
            res = await capHttp.get({ url: resolvedUrl, headers });
            if (res?.url && /^https?:\/\//i.test(res.url)) {
              resolvedUrl = unwrapGoogleConsentUrl(res.url);
            }
          }
        }
        const html = typeof res?.data === "string" ? res.data : "";
        coords =
          coords ||
          (resolvedUrl ? extractCoordsFromText(resolvedUrl) : null) ||
          (html ? extractCoordsFromText(html) : null);
        rawName =
          rawName ||
          (resolvedUrl ? extractPlaceNameFromMapsUrl(resolvedUrl) : null) ||
          (html ? extractMetaContent(html, "og:title") : null);
        if (html && !address) {
          const ogDesc = extractMetaContent(html, "og:description");
          if (ogDesc && !/^★/.test(ogDesc) && ogDesc.length < 180) {
            address = ogDesc;
          }
        }
      }
    } catch {
      /* Sin conexión o error de resolución; seguimos con datos locales */
    }
  }

  const split = splitNameAndAddress(rawName, address);
  const name = split.name;
  address = split.address;

  // Si aún no tenemos coordenadas pero sí dirección o nombre, geocodificar con Nominatim (sin API Key)
  if (!coords && (address || name)) {
    const rawQuery = [name, address].filter(Boolean).join(", ");
    const cleanAddr = (address || name || "")
      .replace(/\bC\/\s*/gi, "Calle ")
      .replace(/\bC\.\s*/gi, "Calle ")
      .replace(/\bAvda?\.?\s*/gi, "Avenida ");
    const candidates = Array.from(
      new Set([address, cleanAddr, rawQuery].map((s) => (s || "").trim()).filter((s) => s.length >= 3))
    );
    for (const q of candidates) {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(q)}`
        );
        if (!res.ok) continue;
        const results = (await res.json()) as Array<{
          lat: string;
          lon: string;
          display_name?: string;
          address?: Record<string, string>;
        }>;
        const first = results[0];
        if (!first) continue;
        const lat = parseFloat(first.lat);
        const lng = parseFloat(first.lon);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          coords = { lat, lng };
          if (first.address) {
            const road = first.address.road || null;
            const postcode = first.address.postcode || null;
            const city =
              first.address.city ||
              first.address.town ||
              first.address.village ||
              first.address.municipality ||
              null;
            const country = first.address.country || null;
            locationDetails = { city, country, road, postcode };
          }
          break;
        }
      } catch {
        /* Intentar siguiente candidato */
      }
    }
  }

  if (coords && (!address || !locationDetails)) {
    try {
      const rev = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat}&lon=${coords.lng}&addressdetails=1`
      );
      if (rev.ok) {
        const data = (await rev.json()) as {
          display_name?: string;
          address?: Record<string, string>;
        };
        if (data.address) {
          const road = data.address.road || null;
          const house = data.address.house_number || null;
          const postcode = data.address.postcode || null;
          const city =
            data.address.city ||
            data.address.town ||
            data.address.village ||
            data.address.municipality ||
            null;
          const country = data.address.country || null;
          locationDetails = { city, country, road, postcode };
          if (!address) {
            const street = [road, house].filter(Boolean).join(", ");
            const shortAddr = [street, postcode, city].filter(Boolean).join(", ");
            address = shortAddr || data.display_name || null;
          }
        } else if (!address && data.display_name) {
          address = data.display_name;
        }
      }
    } catch {
      /* Reverse geocoding opcional */
    }
  }

  let finalName = name;
  let googlePlaceId: string | null = null;
  let description: string | null = null;
  let priceRange: string | null = null;
  let quotaExceeded = false;

  const googleKey = getLocalGooglePlacesKey();
  if (googleKey && (finalName || rawName || address)) {
    const queryForGoogle = [finalName || rawName, address].filter(Boolean).join(", ");
    const gRes = await searchLocalGooglePlaceNew(queryForGoogle, coords);
    if (gRes.quotaExceeded) {
      quotaExceeded = true;
    } else if (gRes.place) {
      if (gRes.place.placeId) googlePlaceId = gRes.place.placeId;
      if (gRes.place.name && !finalName) finalName = gRes.place.name;
      if (gRes.place.formattedAddress) address = gRes.place.formattedAddress;
      if (gRes.place.latitude !== null && gRes.place.longitude !== null) {
        coords = { lat: gRes.place.latitude, lng: gRes.place.longitude };
      }
      if (gRes.place.priceRange) priceRange = gRes.place.priceRange;
      if (gRes.place.description) description = gRes.place.description;
      if (gRes.place.googleMapsUri) resolvedUrl = gRes.place.googleMapsUri;
    }
  }

  const suggestedOccasions = suggestOccasionIdsFromText([finalName, address].filter(Boolean).join(" "));

  return {
    success: true,
    latitude: coords?.lat ?? null,
    longitude: coords?.lng ?? null,
    canonicalMapsUrl: resolvedUrl,
    resolvedUrl,
    quotaExceeded,
    googleMapsUrl: resolvedUrl,
    googlePlaceId,
    name: finalName,
    description,
    priceRange,
    suggestedOccasions,
    address,
    locationDetails,
  };
}

function normalizeAddressQuery(q: string): string {
  return q
    .replace(/\bC\/\s*/gi, "Calle ")
    .replace(/\bC\.\s*/gi, "Calle ")
    .replace(/\bAvda?\.?\s*/gi, "Avenida ")
    .replace(/\bPza\.?\s*/gi, "Plaza ")
    .replace(/\bPº\.?\s*/gi, "Paseo ")
    .replace(/\s+/g, " ")
    .trim();
}

import {
  getLocalGooglePlacesKey,
  searchLocalGooglePlaceNew,
} from "../../local/localGooglePlaces";
import {
  isFoodResult,
  mergeAndDedupeGeocodingResults,
  searchPlacesPhoton,
  type SearchAddressOptions,
} from "../../../../src/lib/photon";
import type { GeocodingResult } from "../../../../src/lib/geocoding";

export async function searchAddressAction(query: string, options?: SearchAddressOptions) {
  const q = query.trim();
  if (q.length < 3) return [];
  const limit = options?.limit ?? 8;
  const photonResults = await searchPlacesPhoton(q, options);
  const foodCount = photonResults.filter((r) => isFoodResult(r)).length;
  if (foodCount >= 3) {
    return photonResults.slice(0, limit);
  }
  const normalized = normalizeAddressQuery(q);
  const candidates = Array.from(new Set([q, normalized].filter((s) => s.length >= 3)));
  let nominatimResults: GeocodingResult[] = [];
  for (const term of candidates) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&extratags=1&q=${encodeURIComponent(term)}`
      );
      if (!res.ok) continue;
      const data = (await res.json()) as Array<{
        display_name: string;
        name?: string;
        lat: string;
        lon: string;
        address?: Record<string, string>;
        extratags?: Record<string, string>;
      }>;
      if (data.length === 0) continue;
      nominatimResults = data.map((item) => ({
        displayName: item.display_name,
        name: item.name || undefined,
        latitude: parseFloat(item.lat),
        longitude: parseFloat(item.lon),
        city:
          item.address?.city ||
          item.address?.town ||
          item.address?.village ||
          item.address?.municipality ||
          undefined,
        province: item.address?.province || item.address?.state || undefined,
        country: item.address?.country || undefined,
        road: item.address?.road || undefined,
        extratags: item.extratags
          ? {
              amenity: item.extratags.amenity,
              cuisine: item.extratags.cuisine,
            }
          : undefined,
        source: "nominatim" as const,
      }));
      break;
    } catch {
      /* Probar siguiente variante */
    }
  }
  if (nominatimResults.length === 0) return photonResults.slice(0, limit);
  return mergeAndDedupeGeocodingResults(photonResults, nominatimResults, limit, options?.city);
}

export async function createPlaceAction(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  if (!name) return { error: "El nombre es obligatorio." };

  const lat = parseFloat(String(formData.get("latitude") || "0")) || 0;
  const lng = parseFloat(String(formData.get("longitude") || "0")) || 0;
  const occIds = parseFormArray(formData, "occasions").length > 0
    ? parseFormArray(formData, "occasions")
    : parseFormArray(formData, "occasionIds");
  const tagValues = parseFormArray(formData, "tags")
    .flatMap((t) => t.split(","))
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const statusRaw = String(formData.get("personalStatus") || "pending");
  const ratingRaw = formData.get("personalRating");
  const rating = ratingRaw ? parseInt(String(ratingRaw), 10) : null;
  const rawCity = String(formData.get("city") || "").trim() || null;
  const rawAddress = String(formData.get("address") || "").trim() || null;
  const rawCountry =
    String(formData.get("country") || "").trim() ||
    parseCityCountry(rawCity, rawAddress).country ||
    null;

  const newPlace: PlaceWithDetails = {
    id: newLocalId(),
    name,
    notes: String(formData.get("notes") || formData.get("description") || "").trim() || null,
    address: rawAddress,
    city: rawCity,
    country: rawCountry,
    latitude: lat,
    longitude: lng,
    updatedAt: new Date(),
    communityPublished: false,
    googlePlaceId: String(formData.get("googlePlaceId") || "").trim() || null,
    mapsUrlKey: null,
    deletedAt: null,
    priceRange: (String(formData.get("priceRange") || "???") as PlaceWithDetails["priceRange"]),
    googleMapsUrl: String(formData.get("googleMapsUrl") || "").trim() || null,
    isClosed: false,
    createdById: "local-user",
    createdByName: "Yo (Local)",
    createdByUsername: "local",
    groupId: null,
    groupName: null,
    groupIcon: null,
    createdAt: new Date(),
    occasions: resolveOccasionsByIds(occIds),
    tags: resolveTagsByNamesOrIds(tagValues),
    extraLocations: [],
    personalStatus: statusRaw === "visited" ? "visited" : "pending",
    rating: rating && rating >= 1 && rating <= 10 ? rating : null,
    privateNotes: String(formData.get("privateNotes") || "").trim() || null,
    experienceStatus: statusRaw === "visited" ? "visited_by_me" : "untried",
    isFavorite: false,
    groupRatingAvg: null,
    groupRatingsCount: 0,
    commentsCount: 0,
    dishes: [],
    canEdit: true,
    canDelete: true,
  };

  saveLocalPlaces([newPlace, ...getLocalPlaces()]);

  const draftId = String(formData.get("draftId") || "").trim();
  if (draftId) {
    saveLocalQuickNotes(getLocalQuickNotes().filter((n) => n.id !== draftId));
  }

  navigateAndroidRoute(`/?focus=${encodeURIComponent(newPlace.id)}`);
  return { success: true, placeId: newPlace.id };
}

export async function updatePlaceAction(placeId: string, formData: FormData) {
  const places = getLocalPlaces();
  const idx = places.findIndex((p) => p.id === placeId);
  if (idx === -1) return { error: "Establecimiento no encontrado." };

  const current = places[idx];
  const name = String(formData.get("name") || current.name).trim();
  const lat = parseFloat(String(formData.get("latitude") ?? current.latitude));
  const lng = parseFloat(String(formData.get("longitude") ?? current.longitude));
  const hasOccasions = formData.has("occasions") || formData.has("occasionIds");
  const occIds = formData.has("occasions")
    ? parseFormArray(formData, "occasions")
    : parseFormArray(formData, "occasionIds");
  const hasTags = formData.has("tags");
  const tagValues = parseFormArray(formData, "tags")
    .flatMap((t) => t.split(","))
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const nextCity = formData.has("city")
    ? String(formData.get("city") || "").trim() || null
    : current.city;
  const nextAddress = formData.has("address")
    ? String(formData.get("address") || "").trim() || null
    : current.address;
  const nextCountry = formData.has("country")
    ? String(formData.get("country") || "").trim() ||
      parseCityCountry(nextCity, nextAddress).country ||
      null
    : current.country || parseCityCountry(nextCity, nextAddress).country || null;
  const isClosedRaw = formData.get("isClosed");
  const nextIsClosed =
    isClosedRaw !== null
      ? String(isClosedRaw) === "true" || String(isClosedRaw) === "1"
      : current.isClosed;

  const updated: PlaceWithDetails = {
    ...current,
    name: name || current.name,
    notes: formData.has("notes") || formData.has("description")
      ? String(formData.get("notes") || formData.get("description") || "").trim() || null
      : current.notes,
    address: nextAddress,
    city: nextCity,
    country: nextCountry,
    latitude: Number.isFinite(lat) ? lat : current.latitude,
    longitude: Number.isFinite(lng) ? lng : current.longitude,
    priceRange: formData.has("priceRange")
      ? (String(formData.get("priceRange")) as PlaceWithDetails["priceRange"])
      : current.priceRange,
    googleMapsUrl: formData.has("googleMapsUrl")
      ? String(formData.get("googleMapsUrl") || "").trim() || null
      : current.googleMapsUrl,
    isClosed: nextIsClosed,
    occasions: hasOccasions ? resolveOccasionsByIds(occIds) : current.occasions,
    tags: hasTags ? resolveTagsByNamesOrIds(tagValues) : current.tags,
    updatedAt: new Date(),
  };

  places[idx] = updated;
  saveLocalPlaces(places);
  return { success: true };
}

export async function deletePlaceAction(placeId: string) {
  const places = getLocalPlaces();
  const target = places.find((p) => p.id === placeId);
  if (!target) return { error: "No encontrado" };
  saveLocalPlaces(places.filter((p) => p.id !== placeId));
  saveLocalTrash([
    { ...target, deletedAt: new Date().toISOString() },
    ...getLocalTrash(),
  ]);
  return { success: true };
}

export async function togglePlaceClosedAction(placeId: string, isClosed: boolean) {
  const places = getLocalPlaces().map((p) => (p.id === placeId ? { ...p, isClosed } : p));
  saveLocalPlaces(places);
  return { success: true };
}

export async function addPlaceLocationAction(
  placeId: string,
  payload: {
    label?: string | null;
    address?: string | null;
    city?: string | null;
    country?: string | null;
    latitude: number | null;
    longitude: number | null;
    googleMapsUrl?: string | null;
    googlePlaceId?: string | null;
  }
) {
  if (
    payload.latitude == null ||
    !Number.isFinite(payload.latitude) ||
    payload.longitude == null ||
    !Number.isFinite(payload.longitude)
  ) {
    return { error: "Las coordenadas de la nueva sede son obligatorias." };
  }
  const places = getLocalPlaces();
  const target = places.find((p) => p.id === placeId);
  if (!target) return { error: "Establecimiento no encontrado." };

  const newLoc = {
    id: newLocalId(),
    placeId,
    label: (payload.label?.trim() || payload.city?.trim() || null),
    address: payload.address?.trim() || null,
    city: payload.city?.trim() || null,
    country:
      payload.country?.trim() ||
      parseCityCountry(payload.city?.trim() || null, payload.address?.trim() || null).country ||
      null,
    latitude: payload.latitude,
    longitude: payload.longitude,
    googleMapsUrl: payload.googleMapsUrl?.trim() || null,
    mapsUrlKey: null,
    googlePlaceId: payload.googlePlaceId?.trim() || null,
    createdAt: new Date(),
  };
  saveLocalPlaces(
    places.map((p) =>
      p.id === placeId
        ? { ...p, extraLocations: [...(p.extraLocations || []), newLoc], updatedAt: new Date() }
        : p
    )
  );
  return { success: true, location: newLoc };
}
export async function deletePlaceLocationAction(placeId: string, locationId: string) {
  const places = getLocalPlaces();
  saveLocalPlaces(
    places.map((p) =>
      p.id === placeId
        ? {
            ...p,
            extraLocations: (p.extraLocations || []).filter((l) => l.id !== locationId),
            updatedAt: new Date(),
          }
        : p
    )
  );
  return { success: true };
}
export async function promotePlaceLocationAction(placeId: string, locationId: string) {
  const places = getLocalPlaces();
  const target = places.find((p) => p.id === placeId);
  if (!target) return { error: "Establecimiento no encontrado." };
  const loc = (target.extraLocations || []).find((l) => l.id === locationId);
  if (!loc) return { error: "Sede no encontrada." };

  const swappedBranch = {
    ...loc,
    label: target.city || loc.label || null,
    address: target.address,
    city: target.city,
    country: target.country,
    latitude: target.latitude,
    longitude: target.longitude,
    googleMapsUrl: target.googleMapsUrl,
    googlePlaceId: target.googlePlaceId,
  };
  saveLocalPlaces(
    places.map((p) =>
      p.id === placeId
        ? {
            ...p,
            address: loc.address ?? p.address,
            city: loc.city ?? p.city,
            country: loc.country ?? p.country,
            latitude: loc.latitude ?? p.latitude,
            longitude: loc.longitude ?? p.longitude,
            googleMapsUrl: loc.googleMapsUrl ?? p.googleMapsUrl,
            googlePlaceId: loc.googlePlaceId ?? p.googlePlaceId,
            extraLocations: (p.extraLocations || []).map((l) =>
              l.id === locationId ? swappedBranch : l
            ),
            updatedAt: new Date(),
          }
        : p
    )
  );
  return { success: true };
}
export async function getTrashPlacesAction(): Promise<TrashPlaceItem[]> {
  return getLocalTrash().map((item) => ({
    id: item.id,
    name: item.name,
    city: item.city,
    groupId: item.groupId,
    groupName: null,
    groupIcon: null,
    deletedAt: new Date(item.deletedAt),
  }));
}
export async function restorePlaceAction(placeId: string) {
  const trash = getLocalTrash();
  const item = trash.find((t) => t.id === placeId);
  if (!item) return { error: "No encontrado" };
  const { deletedAt: _, ...place } = item;
  saveLocalTrash(trash.filter((t) => t.id !== placeId));
  saveLocalPlaces([
    { ...place, deletedAt: null },
    ...getLocalPlaces(),
  ]);
  return { success: true };
}
export async function purgePlaceAction(placeId: string) {
  saveLocalTrash(getLocalTrash().filter((t) => t.id !== placeId));
  return { success: true };
}
export async function getPlaceShareLinkAction() {
  return { error: "Disponible conectando un servidor GastroMap." };
}
export async function checkPlaceAcrossSpacesAction() {
  return {
    inOtherSpaces: [] as CrossSpaceMatch[],
    inTargetSpace: [] as CrossSpaceMatch[],
  };
}
export async function findPotentialDuplicatesAction(input?: {
  name?: string;
  googleMapsUrl?: string | null;
  googlePlaceId?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  excludePlaceId?: string;
}): Promise<PotentialDuplicate[]> {
  if (!input) return [];
  const norm = (s: string) =>
    s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const targetName = input.name ? norm(input.name) : "";
  const targetUrl = input.googleMapsUrl ? input.googleMapsUrl.trim().toLowerCase() : "";
  const targetGid = input.googlePlaceId ? input.googlePlaceId.trim() : "";
  const hasCoords =
    typeof input.latitude === "number" &&
    typeof input.longitude === "number" &&
    !(input.latitude === 0 && input.longitude === 0);

  const matches: PotentialDuplicate[] = [];
  for (const p of getLocalPlaces()) {
    if (input.excludePlaceId && p.id === input.excludePlaceId) continue;
    let reasonCode: PotentialDuplicate["reasonCode"] | null = null;
    let reason = "";
    let distanceMeters: number | null = null;

    if (targetGid && p.googlePlaceId && p.googlePlaceId === targetGid) {
      reasonCode = "google_place_id";
      reason = "Mismo ID de Google Places";
    } else if (targetUrl && p.googleMapsUrl && p.googleMapsUrl.trim().toLowerCase() === targetUrl) {
      reasonCode = "maps_url";
      reason = "Mismo enlace de Google Maps";
    } else if (targetName && norm(p.name) === targetName) {
      reasonCode = "same_name";
      reason = "Mismo nombre";
    } else if (
      hasCoords &&
      typeof p.latitude === "number" &&
      typeof p.longitude === "number" &&
      !(p.latitude === 0 && p.longitude === 0)
    ) {
      const dLat = (p.latitude - (input.latitude as number)) * 111_320;
      const dLng =
        (p.longitude - (input.longitude as number)) *
        111_320 *
        Math.cos((((input.latitude as number) + p.latitude) / 2) * (Math.PI / 180));
      const dist = Math.round(Math.hypot(dLat, dLng));
      if (dist <= 60) {
        reasonCode = "nearby";
        reason = `A ${dist} m`;
        distanceMeters = dist;
      }
    }

    if (reasonCode) {
      matches.push({
        id: p.id,
        name: p.name,
        city: p.city,
        address: p.address,
        priceRange: p.priceRange,
        distanceMeters,
        locationsCount: 1 + (p.extraLocations?.length ?? 0),
        reasonCode,
        reason,
      });
    }
  }
  return matches.slice(0, 8);
}
export async function dismissPlaceHealthMatchesAction() {
  return { success: true };
}
export async function restorePlaceHealthMatchAction() {
  return { success: true };
}
export async function mergeMultiplePlacesAction() {
  return { error: "Solo en servidor" };
}
export async function getCopyTargetSpacesAction() {
  return [] as CopyTargetSpaceOption[];
}
export async function previewCopyPlacesAction() {
  return [] as CopyConflictPreview[];
}
export async function bulkCopyPlacesAction() {
  return { success: true, copiedCount: 0 };
}
export async function bulkDeletePlacesAction(placeIds: string[]) {
  const drop = new Set(placeIds.map((id) => id.trim()).filter(Boolean));
  if (drop.size === 0) return { success: true, deletedCount: 0 };
  const current = getLocalPlaces();
  const toDelete = current.filter((p) => drop.has(p.id));
  if (toDelete.length === 0) return { success: true, deletedCount: 0 };
  const nowIso = new Date().toISOString();
  saveLocalTrash([
    ...toDelete.map((p) => ({ ...p, deletedAt: nowIso })),
    ...getLocalTrash().filter((t) => !drop.has(t.id)),
  ]);
  saveLocalPlaces(current.filter((p) => !drop.has(p.id)));
  return { success: true, deletedCount: toDelete.length };
}
export async function undoBulkCopyAction() {
  return { success: true };
}
