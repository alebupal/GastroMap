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
} from "../../../../../src/lib/actions/places";
import {
  getLocalOccasions,
  getLocalPlaces,
  getLocalTags,
  getLocalTrash,
  newLocalId,
  saveLocalPlaces,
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

export async function parseUrlAction(rawUrl: string) {
  const trimmed = (rawUrl || "").trim();
  const urlMatch = trimmed.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const qMatch = trimmed.match(/[?&](?:q|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const rawMatch = trimmed.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  const match = urlMatch || qMatch || rawMatch;
  const lat = match ? parseFloat(match[1]) : null;
  const lng = match ? parseFloat(match[2]) : null;
  const valid =
    lat !== null && lng !== null && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  const httpUrl = /^https?:\/\//i.test(trimmed) ? trimmed : null;

  return {
    success: true,
    latitude: valid ? lat : null,
    longitude: valid ? lng : null,
    canonicalMapsUrl: httpUrl,
    resolvedUrl: httpUrl,
    quotaExceeded: false,
    googleMapsUrl: httpUrl,
    googlePlaceId: null as string | null,
    name: null as string | null,
    description: null as string | null,
    priceRange: null as string | null,
    suggestedOccasions: [] as string[],
    address: null as string | null,
    locationDetails: null as {
      city?: string | null;
      country?: string | null;
      road?: string | null;
      postcode?: string | null;
    } | null,
  };
}

export async function searchAddressAction(query: string) {
  const q = query.trim();
  if (q.length < 3) return [];
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&q=${encodeURIComponent(q)}`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      display_name: string;
      lat: string;
      lon: string;
      address?: Record<string, string>;
    }>;
    return data.map((item) => ({
      displayName: item.display_name,
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon),
      city:
        item.address?.city ||
        item.address?.town ||
        item.address?.village ||
        item.address?.municipality ||
        null,
      country: item.address?.country || null,
      road: item.address?.road || null,
    }));
  } catch {
    return [];
  }
}

export async function createPlaceAction(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  if (!name) return { error: "El nombre es obligatorio." };

  const lat = parseFloat(String(formData.get("latitude") || "0")) || 0;
  const lng = parseFloat(String(formData.get("longitude") || "0")) || 0;
  const occIds = parseFormArray(formData, "occasionIds");
  const tagValues = parseFormArray(formData, "tags");
  const statusRaw = String(formData.get("personalStatus") || "pending");
  const ratingRaw = formData.get("personalRating");
  const rating = ratingRaw ? parseInt(String(ratingRaw), 10) : null;

  const newPlace: PlaceWithDetails = {
    id: newLocalId(),
    name,
    description: String(formData.get("description") || "").trim() || null,
    address: String(formData.get("address") || "").trim() || null,
    city: String(formData.get("city") || "").trim() || null,
    country: String(formData.get("country") || "").trim() || null,
    latitude: lat,
    longitude: lng,
    priceRange: (String(formData.get("priceRange") || "< 20 €") as PlaceWithDetails["priceRange"]),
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
  const occIds = parseFormArray(formData, "occasionIds");
  const tagValues = parseFormArray(formData, "tags");

  const updated: PlaceWithDetails = {
    ...current,
    name: name || current.name,
    description: formData.has("description")
      ? String(formData.get("description") || "").trim() || null
      : current.description,
    address: formData.has("address")
      ? String(formData.get("address") || "").trim() || null
      : current.address,
    city: formData.has("city")
      ? String(formData.get("city") || "").trim() || null
      : current.city,
    country: formData.has("country")
      ? String(formData.get("country") || "").trim() || null
      : current.country,
    latitude: Number.isFinite(lat) ? lat : current.latitude,
    longitude: Number.isFinite(lng) ? lng : current.longitude,
    priceRange: formData.has("priceRange")
      ? (String(formData.get("priceRange")) as PlaceWithDetails["priceRange"])
      : current.priceRange,
    googleMapsUrl: formData.has("googleMapsUrl")
      ? String(formData.get("googleMapsUrl") || "").trim() || null
      : current.googleMapsUrl,
    occasions: occIds.length > 0 ? resolveOccasionsByIds(occIds) : current.occasions,
    tags: tagValues.length > 0 ? resolveTagsByNamesOrIds(tagValues) : current.tags,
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

export async function addPlaceLocationAction() {
  return { error: "Multisede no disponible en modo local básico." };
}
export async function deletePlaceLocationAction() {
  return { success: true };
}
export async function promotePlaceLocationAction() {
  return { success: true };
}
export async function getTrashPlacesAction(): Promise<TrashPlaceItem[]> {
  return [];
}
export async function restorePlaceAction(placeId: string) {
  const trash = getLocalTrash();
  const item = trash.find((t) => t.id === placeId);
  if (!item) return { error: "No encontrado" };
  const { deletedAt: _, ...place } = item;
  saveLocalTrash(trash.filter((t) => t.id !== placeId));
  saveLocalPlaces([place, ...getLocalPlaces()]);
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
export async function findPotentialDuplicatesAction() {
  return [] as PotentialDuplicate[];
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
export async function bulkDeletePlacesAction() {
  return { success: true };
}
export async function undoBulkCopyAction() {
  return { success: true };
}
