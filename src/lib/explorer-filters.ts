import { normalizeSearchText } from "@/lib/search";
import { parseCityCountry, resolveFilterCity } from "@/lib/location";
import { scorePlaceByTaste, type TasteProfile } from "@/lib/taste";
import type { PlaceWithDetails } from "@/lib/actions/places";
import type {
  SavedFilterExperience,
  SavedFilterFriendsMode,
  SavedFilterSortBy,
} from "@/lib/saved-filter-criteria";

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface MapBoundsFilter {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface ExplorerFilterParams {
  placesData: PlaceWithDetails[];
  searchIndexMap: Map<string, string>;
  textSearch: string;
  selectedOccasions: string[];
  selectedTags: string[];
  selectedDishes?: string[];
  selectedPrices: string[];
  selectedCountries: string[];
  selectedCities: string[];
  selectedTowns: string[];
  workspaceMode: "group" | "personal" | "all";
  selectedSpaceFilterIds: string[];
  experienceFilter: Exclude<SavedFilterExperience, "visited_by_others">;
  minRating: number | null;
  minComments?: number | null;
  selectedFriendIds: string[];
  friendsFilterMode: SavedFilterFriendsMode;
  includeMeWithFriends: boolean;
  onlyAddedByMe: boolean;
  onlyGroupUntried: boolean;
  onlyGroupGems?: boolean;
  onlyFavorites?: boolean;
  onlyPending?: boolean;
  onlyWithDishes?: boolean;
  showClosedPlaces: boolean;
  currentUserId: string;
  userLocation: GeoPoint | null;
  customMapPoint: GeoPoint | null;
  radiusKm: number | null;
  mapBoundsFilter: MapBoundsFilter | null;
  activeListPlaceIds: string[] | null;
  sortBy: SavedFilterSortBy;
  tasteProfile: TasteProfile;
}

/**
 * Fórmula de Haversine para cálculo instantáneo de distancia en cliente (metros).
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

/**
 * Pre-indexa el texto normalizado por establecimiento para búsqueda instantánea.
 * Incluye los sinónimos configurados para cada etiqueta (p. ej. cookie ↔ galleta).
 */
export function buildSearchIndexMap(
  placesData: PlaceWithDetails[],
  tagSynonymsMap?: Map<string, string[]>
): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of placesData) {
    const expandedSynonyms = tagSynonymsMap
      ? p.tags.flatMap((tg) => tagSynonymsMap.get(normalizeSearchText(tg)) || [])
      : [];
    map.set(
      p.id,
      normalizeSearchText(
        [
          p.name,
          p.city || "",
          p.address || "",
          p.notes || "",
          p.privateNotes || "",
          p.createdByName || "",
          p.createdByUsername || "",
          p.createdByUsername ? `@${p.createdByUsername}` : "",
          ...p.tags,
          ...expandedSynonyms,
          ...p.occasions,
          ...(p.dishes || []).map((d) => d.name),
          ...(p.commentsTexts || []),
          ...(p.commentAuthors || []),
          ...(p.extraLocations || []).flatMap((loc) => [
            loc.label || "",
            loc.city || "",
            loc.address || "",
          ]),
          p.groupName || "",
        ].join(" ")
      )
    );
  }
  return map;
}

/**
 * Aplica todos los filtros del explorador y ordena el resultado según `sortBy`.
 */
export function filterAndSortPlaces(params: ExplorerFilterParams): PlaceWithDetails[] {
  const {
    placesData,
    searchIndexMap,
    textSearch,
    selectedOccasions,
    selectedTags,
    selectedDishes = [],
    selectedPrices,
    selectedCountries,
    selectedCities,
    selectedTowns,
    workspaceMode,
    selectedSpaceFilterIds,
    experienceFilter,
    minRating,
    minComments = null,
    selectedFriendIds,
    friendsFilterMode,
    includeMeWithFriends,
    onlyAddedByMe,
    onlyGroupUntried,
    onlyGroupGems = false,
    onlyFavorites = false,
    onlyPending = false,
    onlyWithDishes = false,
    showClosedPlaces,
    currentUserId,
    userLocation,
    customMapPoint,
    radiusKm,
    mapBoundsFilter,
    activeListPlaceIds,
    sortBy,
    tasteProfile,
  } = params;

  const refPoint = customMapPoint || userLocation;
  let result = refPoint
    ? placesData.map((place) => {
        let distanceMeters = place.distanceMeters ?? null;
        const candidates: Array<{ lat: number; lng: number }> = [];
        if (place.latitude != null && place.longitude != null) {
          candidates.push({ lat: place.latitude, lng: place.longitude });
        }
        for (const loc of place.extraLocations || []) {
          if (loc.latitude != null && loc.longitude != null) {
            candidates.push({ lat: loc.latitude, lng: loc.longitude });
          }
        }
        if (candidates.length > 0) {
          let bestDist = Infinity;
          for (const c of candidates) {
            const d = calculateDistanceMeters(refPoint.latitude, refPoint.longitude, c.lat, c.lng);
            if (d < bestDist) bestDist = d;
          }
          distanceMeters = bestDist;
        }
        if (distanceMeters === (place.distanceMeters ?? null)) {
          return place;
        }
        return {
          ...place,
          distanceMeters,
        };
      })
    : placesData;

  if (!showClosedPlaces) {
    result = result.filter((p) => !p.isClosed);
  }

  if (textSearch.trim().length > 0) {
    const q = normalizeSearchText(textSearch);
    const tokens = q.split(/\s+/).filter(Boolean);
    result = result.filter((p) => {
      const searchableText = searchIndexMap.get(p.id) || "";
      return (
        searchableText.includes(q) ||
        (tokens.length > 1 && tokens.every((tok) => searchableText.includes(tok)))
      );
    });
  }

  if (selectedOccasions.length > 0) {
    result = result.filter((p) => p.occasions.some((occ) => selectedOccasions.includes(occ)));
  }

  if (selectedTags.length > 0) {
    result = result.filter((p) => selectedTags.every((t) => p.tags.includes(t)));
  }

  if (selectedPrices.length > 0) {
    result = result.filter(
      (p) => selectedPrices.includes(p.priceRange) || p.priceRange === "???"
    );
  }

  if (experienceFilter === "visited_by_me") {
    result = result.filter(
      (p) => p.personalStatus === "visited" || (p.rating !== null && (p.rating ?? 0) > 0)
    );
  } else if (experienceFilter === "untried") {
    result = result.filter(
      (p) => p.personalStatus !== "visited" && (!p.rating || p.rating === 0)
    );
  }
  if (experienceFilter === "favorite" || onlyFavorites) {
    result = result.filter((p) => p.isFavorite === true);
  }
  if (experienceFilter === "pending" || onlyPending) {
    result = result.filter((p) => p.personalStatus === "pending");
  }

  if (activeListPlaceIds) {
    const listIdSet = new Set(activeListPlaceIds);
    result = result.filter((p) => listIdSet.has(p.id));
  }

  if (refPoint && radiusKm && radiusKm > 0) {
    const radiusMeters = radiusKm * 1000;
    result = result.filter((p) => p.distanceMeters != null && p.distanceMeters <= radiusMeters);
  }

  if (mapBoundsFilter) {
    result = result.filter((p) => {
      const coords = [
        { lat: p.latitude, lng: p.longitude },
        ...(p.extraLocations || []).map((loc) => ({ lat: loc.latitude, lng: loc.longitude })),
      ];
      return coords.some(
        (c) =>
          c.lat != null &&
          c.lng != null &&
          c.lat <= mapBoundsFilter.north &&
          c.lat >= mapBoundsFilter.south &&
          c.lng <= mapBoundsFilter.east &&
          c.lng >= mapBoundsFilter.west
      );
    });
  }

  if (workspaceMode === "all" && selectedSpaceFilterIds.length > 0) {
    result = result.filter((p) => {
      const spaceId = p.groupId || "personal";
      return selectedSpaceFilterIds.includes(spaceId);
    });
  }

  if (selectedCountries.length > 0) {
    result = result.filter((p) => {
      const locations = [
        { city: p.city, address: p.address, country: p.country },
        ...(p.extraLocations || []),
      ];
      return locations.some((loc) =>
        selectedCountries.includes(loc.country || parseCityCountry(loc.city, loc.address).country)
      );
    });
  }

  if (selectedCities.length > 0) {
    result = result.filter((p) => {
      const locations = [
        { city: p.city, address: p.address, country: p.country },
        ...(p.extraLocations || []),
      ];
      return locations.some((loc) =>
        selectedCities.includes(resolveFilterCity(loc.city, loc.address, loc.country))
      );
    });
  }

  if (selectedTowns.length > 0) {
    result = result.filter((p) => {
      const locations = [
        { city: p.city, address: p.address },
        ...(p.extraLocations || []),
      ];
      return locations.some((loc) =>
        selectedTowns.includes(parseCityCountry(loc.city, loc.address).city.trim())
      );
    });
  }

  if (minRating !== null) {
    result = result.filter((p) => p.rating !== null && p.rating !== undefined && p.rating >= minRating);
  }

  if (minComments !== null && minComments > 0) {
    result = result.filter((p) => (p.commentsCount ?? p.commentsTexts?.length ?? 0) >= minComments);
  }

  if (onlyAddedByMe) {
    result = result.filter((p) => p.createdById === currentUserId);
  }
  if (onlyGroupUntried) {
    result = result.filter((p) => (p.visitedUserIds?.length || 0) === 0);
  }
  if (onlyGroupGems) {
    result = result.filter((p) => {
      const iVisited = p.personalStatus === "visited" || (p.rating !== null && (p.rating ?? 0) > 0);
      if (iVisited) return false;
      return (p.highRatedUserIds || []).some((uid) => uid !== currentUserId);
    });
  }
  if (onlyWithDishes) {
    result = result.filter((p) => (p.dishes?.length || 0) > 0);
  }
  if (selectedDishes.length > 0) {
    result = result.filter((p) =>
      selectedDishes.some((dishNorm) =>
        (p.dishes || []).some((d) => d.normalizedName === dishNorm)
      )
    );
  }

  if (selectedFriendIds.length > 0) {
    const targetUserIds = includeMeWithFriends
      ? Array.from(new Set([currentUserId, ...selectedFriendIds]))
      : selectedFriendIds;

    result = result.filter((p) => {
      const visited = p.visitedUserIds || [];
      const pending = p.pendingUserIds || [];
      const favorites = p.favoriteUserIds || [];
      const highRated = p.highRatedUserIds || [];
      if (friendsFilterMode === "pending_all") {
        return targetUserIds.every((uid) => pending.includes(uid));
      }
      if (friendsFilterMode === "pending_any") {
        return (
          targetUserIds.some((uid) => pending.includes(uid)) &&
          targetUserIds.every((uid) => !visited.includes(uid))
        );
      }
      if (friendsFilterMode === "pending_any_even_visited") {
        return targetUserIds.some((uid) => pending.includes(uid));
      }
      if (friendsFilterMode === "favorites_any") {
        return targetUserIds.some((uid) => favorites.includes(uid));
      }
      if (friendsFilterMode === "favorites_all") {
        return targetUserIds.every((uid) => favorites.includes(uid));
      }
      if (friendsFilterMode === "favorite_for_new") {
        return (
          targetUserIds.some((uid) => favorites.includes(uid)) &&
          targetUserIds.some((uid) => !visited.includes(uid))
        );
      }
      if (friendsFilterMode === "rated_high_any") {
        return targetUserIds.some((uid) => highRated.includes(uid));
      }
      if (friendsFilterMode === "discover_for_some") {
        return (
          targetUserIds.some((uid) => visited.includes(uid)) &&
          targetUserIds.some((uid) => !visited.includes(uid))
        );
      }
      if (friendsFilterMode === "visited_all") {
        return targetUserIds.every((uid) => visited.includes(uid));
      }
      if (friendsFilterMode === "added_by_group") {
        return targetUserIds.includes(p.createdById);
      }
      return targetUserIds.every((uid) => !visited.includes(uid));
    });
  }

  const priceOrder: Record<string, number> = {
    "€": 1,
    "€€": 2,
    "€€€": 3,
    "€€€€": 4,
    "???": 99,
  };

  if (sortBy === "distance" && (userLocation || customMapPoint)) {
    result.sort((a, b) => {
      if (a.distanceMeters == null) return 1;
      if (b.distanceMeters == null) return -1;
      return a.distanceMeters - b.distanceMeters;
    });
  } else if (sortBy === "name") {
    result.sort((a, b) => a.name.localeCompare(b.name, "es"));
  } else if (sortBy === "price_asc") {
    result.sort((a, b) => (priceOrder[a.priceRange] ?? 99) - (priceOrder[b.priceRange] ?? 99));
  } else if (sortBy === "price_desc") {
    result.sort((a, b) => {
      const pa = a.priceRange === "???" ? -1 : (priceOrder[a.priceRange] ?? -1);
      const pb = b.priceRange === "???" ? -1 : (priceOrder[b.priceRange] ?? -1);
      return pb - pa;
    });
  } else if (sortBy === "rating") {
    result.sort((a, b) => {
      const ra = a.rating ?? -1;
      const rb = b.rating ?? -1;
      if (rb !== ra) return rb - ra;
      return a.name.localeCompare(b.name, "es");
    });
  } else if (sortBy === "for_you") {
    result.sort((a, b) => {
      const diff = scorePlaceByTaste(b, tasteProfile) - scorePlaceByTaste(a, tasteProfile);
      if (Math.abs(diff) > 0.01) return diff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  } else {
    result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  // Cuando se muestran sitios cerrados, mandarlos siempre al final manteniendo el orden elegido
  if (showClosedPlaces) {
    result.sort((a, b) => Number(Boolean(a.isClosed)) - Number(Boolean(b.isClosed)));
  }

  return result;
}
