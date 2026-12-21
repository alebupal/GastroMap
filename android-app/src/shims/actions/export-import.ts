import type { ImportPlacePayload } from "../../../../../src/lib/actions/export-import";
import type { PlaceWithDetails } from "../../../../../src/lib/actions/places";
import { getLocalPlaces, newLocalId, saveLocalPlaces } from "../../local/localStore";

export type { ImportPlacePayload };

export async function importPlacesAction(items: ImportPlacePayload[]) {
  if (!Array.isArray(items) || items.length === 0) {
    return { error: "No hay establecimientos válidos para importar." };
  }
  const current = getLocalPlaces();
  const created: PlaceWithDetails[] = items
    .filter((i) => Boolean(i?.name?.trim()))
    .map((item) => ({
      id: newLocalId(),
      name: item.name.trim(),
      description: null,
      address: item.address ?? null,
      city: item.city ?? null,
      country: null,
      latitude: Number(item.latitude ?? 0) || 0,
      longitude: Number(item.longitude ?? 0) || 0,
      priceRange: (item.priceRange as PlaceWithDetails["priceRange"]) || "< 20 €",
      googleMapsUrl: item.googleMapsUrl ?? null,
      isClosed: false,
      createdById: "local-user",
      createdByName: "Yo (Local)",
      createdByUsername: "local",
      groupId: null,
      groupName: null,
      groupIcon: null,
      createdAt: new Date(),
      occasions: [],
      tags: (item.tags ?? []).map((name) => ({ id: newLocalId(), name })),
      extraLocations: [],
      myStatus: item.personalStatus === "visited" ? "visited" : "pending",
      myRating: null,
      myPrivateNotes: item.notes ?? null,
      isFavorite: false,
      groupAvgRating: null,
      groupRatingsCount: 0,
      commentsCount: 0,
      dishesCount: 0,
      topDish: null,
    }));

  saveLocalPlaces([...created, ...current]);
  return { success: true, importedCount: created.length, skippedCount: 0, truncatedCount: 0 };
}

export async function resolveBulkMapLinksAction(urls: string[]) {
  return {
    resolved: urls.map((url) => ({
      url,
      latitude: null,
      longitude: null,
      name: null,
      city: null,
      address: null,
    })),
  };
}
