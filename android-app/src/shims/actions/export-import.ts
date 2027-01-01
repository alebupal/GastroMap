import type { ImportPlacePayload } from "../../../../src/lib/actions/export-import";
import type { PlaceWithDetails } from "../../../../src/lib/actions/places";
import {
  isAppleMapsUrl,
  isValidGoogleMapsUrl,
  parseRawCoordinates,
} from "../../../../src/lib/maps";
import { formatCityCountry } from "../../../../src/lib/location";
import {
  getLocalDishesMap,
  getLocalPlaces,
  getLocalTags,
  newLocalId,
  saveLocalDishesMap,
  saveLocalPlaces,
  saveLocalTags,
} from "../../local/localStore";
import { parseUrlAction } from "./places";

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
  const currentTags = getLocalTags();
  const knownTagNames = new Set(currentTags.map((t) => t.name.toLowerCase()));
  const nextTags = [...currentTags];
  const existingUrls = new Set(
    current.map((p) => (p.googleMapsUrl || "").trim().toLowerCase()).filter(Boolean)
  );
  const existingNameCity = new Set(
    current.map((p) => `${p.name.trim().toLowerCase()}::${(p.city || "").trim().toLowerCase()}`)
  );
  let skippedCount = 0;

  const created: PlaceWithDetails[] = [];
  for (const item of items) {
    if (!item?.name?.trim()) continue;
    const cleanName = item.name.trim();
    const cleanCity = item.city?.trim() || "";
    const urlKey = (item.googleMapsUrl || "").trim().toLowerCase();
    const nameCityKey = `${cleanName.toLowerCase()}::${cleanCity.toLowerCase()}`;
    if ((urlKey && existingUrls.has(urlKey)) || existingNameCity.has(nameCityKey)) {
      skippedCount++;
      continue;
    }
    if (urlKey) existingUrls.add(urlKey);
    existingNameCity.add(nameCityKey);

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
    const cleanTags = (item.tags ?? []).map((name) => String(name).trim()).filter(Boolean);
    for (const tg of cleanTags) {
      if (!knownTagNames.has(tg.toLowerCase())) {
        knownTagNames.add(tg.toLowerCase());
        nextTags.push({ id: newLocalId(), name: tg });
      }
    }

    created.push({
      id: placeId,
      name: cleanName,
      notes: item.notes ?? null,
      address: item.address ?? null,
      city: cleanCity || null,
      country: item.country ?? null,
      latitude: Number(item.latitude ?? 0) || 0,
      longitude: Number(item.longitude ?? 0) || 0,
      updatedAt: new Date(),
      communityPublished: false,
      googlePlaceId: null,
      mapsUrlKey: null,
      deletedAt: null,
      priceRange: (item.priceRange as PlaceWithDetails["priceRange"]) || "???",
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
      tags: cleanTags,
      extraLocations: [],
      personalStatus,
      rating: ratingVal,
      privateNotes: null,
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
    });
  }

  saveLocalDishesMap(dishesMap);
  if (nextTags.length !== currentTags.length) saveLocalTags(nextTags);
  saveLocalPlaces([...created, ...current]);
  return { success: true, importedCount: created.length, skippedCount, truncatedCount: 0 };
}

export async function resolveBulkMapLinksAction(
  rawText: string,
  _targetSpace?: string | null
): Promise<{
  items: ImportPlacePayload[];
  failedCount: number;
  totalLinks: number;
  error?: string;
}> {
  void _targetSpace;
  const rawMatches = String(rawText || "").match(/https?:\/\/[^\s<>"]+/gi) || [];
  const validUrls = rawMatches
    .map((u) => u.replace(/[),.;]+$/, "").trim())
    .filter((u) => isValidGoogleMapsUrl(u) || isAppleMapsUrl(u));

  const rawCoordEntries = String(rawText || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/https?:\/\//i.test(line))
    .map((line) => {
      const coords = parseRawCoordinates(line);
      return coords ? `${coords.latitude},${coords.longitude}` : null;
    })
    .filter((entry): entry is string => Boolean(entry));

  const cleanedUrls = Array.from(new Set([...validUrls, ...rawCoordEntries])).slice(0, 20);
  if (cleanedUrls.length === 0) {
    return { items: [], failedCount: 0, totalLinks: 0 };
  }

  const items: ImportPlacePayload[] = [];
  let failedCount = 0;

  for (let i = 0; i < cleanedUrls.length; i += 3) {
    const chunk = cleanedUrls.slice(i, i + 3);
    const resolvedChunk = await Promise.all(
      chunk.map(async (url) => {
        try {
          return { url, parsed: await parseUrlAction(url) };
        } catch {
          return { url, parsed: null };
        }
      })
    );

    for (const { url, parsed } of resolvedChunk) {
      if (!parsed || !parsed.name || parsed.name.trim().length < 2) {
        failedCount++;
        continue;
      }
      const city = parsed.locationDetails?.city
        ? formatCityCountry(parsed.locationDetails.city, parsed.locationDetails.country ?? undefined)
        : null;
      items.push({
        name: parsed.name.trim(),
        city,
        address: parsed.address || null,
        latitude: parsed.latitude ?? null,
        longitude: parsed.longitude ?? null,
        priceRange: parsed.priceRange || "???",
        googleMapsUrl: parsed.canonicalMapsUrl || parsed.resolvedUrl || url,
        notes: parsed.description || null,
        occasions: parsed.suggestedOccasions || [],
      });
    }
  }

  return {
    items,
    failedCount,
    totalLinks: cleanedUrls.length,
  };
}
