import type { ImportPlacePayload } from "../../../../src/lib/actions/export-import";
import type { PlaceWithDetails } from "../../../../src/lib/actions/places";
import {
  getLocalDishesMap,
  getLocalPlaces,
  newLocalId,
  saveLocalDishesMap,
  saveLocalPlaces,
} from "../../local/localStore";

export type { ImportPlacePayload };

type ExtendedImportPayload = ImportPlacePayload & {
  country?: string | null;
  occasions?: string[];
  rating?: number | null;
  isFavorite?: boolean;
  dishes?: Array<{ name: string; votesCount?: number } | string>;
};

export async function importPlacesAction(items: ExtendedImportPayload[]) {
  if (!Array.isArray(items) || items.length === 0) {
    return { error: "No hay establecimientos válidos para importar." };
  }
  const current = getLocalPlaces();
  const dishesMap = { ...getLocalDishesMap() };
  const created: PlaceWithDetails[] = items
    .filter((i) => Boolean(i?.name?.trim()))
    .map((item) => {
      const placeId = newLocalId();
      const rawDishes = Array.isArray(item.dishes) ? item.dishes : [];
      const dishRecords = rawDishes
        .map((d) => {
          const name = (typeof d === "string" ? d : d?.name || "").trim();
          const votesCount =
            typeof d === "string" ? 1 : Math.max(1, Number(d?.votesCount || 1));
          if (!name) return null;
          return {
            id: newLocalId(),
            placeId,
            name,
            createdById: "local-user",
            authorName: "Yo (Local)",
            createdAt: new Date().toISOString(),
            votesCount,
            votedByMe: true,
          };
        })
        .filter((d): d is NonNullable<typeof d> => Boolean(d));

      if (dishRecords.length > 0) {
        dishesMap[placeId] = dishRecords;
      }

      const personalStatus: "pending" | "visited" =
        item.personalStatus === "visited" ? "visited" : "pending";
      const ratingVal =
        typeof item.rating === "number" && item.rating >= 1 && item.rating <= 10
          ? item.rating
          : null;

      return {
        id: placeId,
        name: item.name.trim(),
        notes: item.notes ?? null,
        address: item.address ?? null,
        city: item.city ?? null,
        country: item.country ?? null,
        latitude: Number(item.latitude ?? 0) || 0,
        longitude: Number(item.longitude ?? 0) || 0,
        updatedAt: new Date(),
        communityPublished: false,
        googlePlaceId: null,
        mapsUrlKey: null,
        deletedAt: null,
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
        occasions: Array.isArray(item.occasions)
          ? item.occasions.map((o) => String(o).trim()).filter(Boolean)
          : [],
        tags: (item.tags ?? []).map((name) => String(name).trim()).filter(Boolean),
        extraLocations: [],
        personalStatus,
        rating: ratingVal,
        privateNotes: item.notes ?? null,
        experienceStatus: personalStatus === "visited" ? "visited_by_me" : "untried",
        isFavorite: Boolean(item.isFavorite),
        groupRatingAvg: null,
        groupRatingsCount: 0,
        commentsCount: 0,
        dishes: dishRecords.map((d) => ({
          id: d.id,
          name: d.name,
          normalizedName: d.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(),
          votesCount: d.votesCount,
        })),
        canEdit: true,
        canDelete: true,
      };
    });

  saveLocalDishesMap(dishesMap);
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
