import type {
  AdminStatsData,
  CountItem,
  GroupStatsData,
  TopDishStat,
  UserStatsData,
} from "../../../../src/lib/actions/stats";
import { getLocalDishesMap, getLocalOccasions, getLocalPlaces } from "../../local/localStore";

export type { AdminStatsData, CountItem, GroupStatsData, UserStatsData };

function toCountItems(map: Map<string, { count: number; icon?: string }>): CountItem[] {
  return Array.from(map.entries())
    .map(([label, val]) => ({ label, count: val.count, icon: val.icon }))
    .sort((a, b) => b.count - a.count);
}

export async function getUserStatsAction(
  selectedYear?: number,
  _spaceFilter?: string
): Promise<UserStatsData> {
  void _spaceFilter;
  const targetYear = selectedYear || new Date().getFullYear();
  const places = getLocalPlaces();
  const dishesMap = getLocalDishesMap();

  const occasionById = new Map(getLocalOccasions().map((o) => [o.id, o]));

  const visited = places.filter((p) => p.personalStatus === "visited");
  const pending = places.filter((p) => p.personalStatus === "pending");
  const favorites = places.filter((p) => p.isFavorite);
  const rated = places.filter((p) => typeof p.rating === "number");
  const averageRating =
    rated.length > 0
      ? Number(
          (rated.reduce((acc, p) => acc + (p.rating ?? 0), 0) / rated.length).toFixed(1)
        )
      : null;

  const cities = new Map<string, { count: number }>();
  const countries = new Map<string, { count: number }>();
  const occasions = new Map<string, { count: number; icon?: string }>();
  const tags = new Map<string, { count: number }>();
  const prices = new Map<string, { count: number }>();

  const cityPassport = new Map<string, { country: string; total: number; visited: number; pending: number }>();
  const countryPassport = new Map<string, { total: number; visited: number; pending: number }>();

  for (const p of places) {
    if (p.city) {
      cities.set(p.city, { count: (cities.get(p.city)?.count ?? 0) + 1 });
      const prev = cityPassport.get(p.city) ?? {
        country: p.country || "",
        total: 0,
        visited: 0,
        pending: 0,
      };
      prev.total += 1;
      if (p.personalStatus === "visited") prev.visited += 1;
      else prev.pending += 1;
      cityPassport.set(p.city, prev);
    }
    if (p.country) {
      countries.set(p.country, { count: (countries.get(p.country)?.count ?? 0) + 1 });
      const prev = countryPassport.get(p.country) ?? { total: 0, visited: 0, pending: 0 };
      prev.total += 1;
      if (p.personalStatus === "visited") prev.visited += 1;
      else prev.pending += 1;
      countryPassport.set(p.country, prev);
    }
    prices.set(p.priceRange, { count: (prices.get(p.priceRange)?.count ?? 0) + 1 });
    for (const occId of p.occasions) {
      const occ = occasionById.get(occId);
      const occName = occ?.name ?? occId;
      const prev = occasions.get(occName) ?? { count: 0, icon: occ?.icon };
      prev.count += 1;
      occasions.set(occName, prev);
    }
    for (const tagName of p.tags) {
      tags.set(tagName, { count: (tags.get(tagName)?.count ?? 0) + 1 });
    }
  }

  const placeById = new Map(places.map((p) => [p.id, p]));
  const topDishes: TopDishStat[] = [];
  for (const [placeId, list] of Object.entries(dishesMap)) {
    const place = placeById.get(placeId);
    if (!place) continue;
    for (const d of list) {
      topDishes.push({
        id: d.id,
        name: d.name,
        votesCount: d.votesCount,
        placeId,
        placeName: place.name,
        placeCity: place.city,
      });
    }
  }
  topDishes.sort((a, b) => b.votesCount - a.votesCount);

  const yearSet = new Set<number>([new Date().getFullYear()]);
  for (const p of places) {
    const y1 = p.createdAt ? new Date(p.createdAt).getFullYear() : NaN;
    const y2 = p.updatedAt ? new Date(p.updatedAt).getFullYear() : NaN;
    if (Number.isFinite(y1) && y1 >= 2020) yearSet.add(y1);
    if (Number.isFinite(y2) && y2 >= 2020) yearSet.add(y2);
  }
  const availableYears = Array.from(yearSet).sort((a, b) => b - a);

  const yearPlaces = places.filter((p) => {
    const y = p.createdAt ? new Date(p.createdAt).getFullYear() : new Date().getFullYear();
    return y === targetYear;
  });
  const yearVisited = yearPlaces.filter((p) => p.personalStatus === "visited");
  const yearFavorites = yearPlaces.filter((p) => p.isFavorite);
  const yearRated = yearPlaces.filter((p) => typeof p.rating === "number");
  const yearTopRated = [...yearRated].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0];
  const yearCities = new Map<string, { count: number }>();
  const yearOccs = new Map<string, { count: number; icon?: string }>();
  const yearTags = new Map<string, { count: number }>();
  for (const p of yearPlaces) {
    if (p.city) yearCities.set(p.city, { count: (yearCities.get(p.city)?.count ?? 0) + 1 });
    for (const occId of p.occasions) {
      const occ = occasionById.get(occId);
      const occName = occ?.name ?? occId;
      const prev = yearOccs.get(occName) ?? { count: 0, icon: occ?.icon };
      prev.count += 1;
      yearOccs.set(occName, prev);
    }
    for (const tg of p.tags) {
      yearTags.set(tg, { count: (yearTags.get(tg)?.count ?? 0) + 1 });
    }
  }
  const yearTopOcc = toCountItems(yearOccs)[0];
  const yearTopTag = toCountItems(yearTags)[0];

  return {
    visitedCount: visited.length,
    pendingCount: pending.length,
    unexploredCount: Math.max(0, places.length - visited.length),
    totalAvailablePlaces: places.length,
    favoritesCount: favorites.length,
    contributedPlacesCount: places.length,
    commentsCount: 0,
    averageRating,
    topCities: toCountItems(cities).slice(0, 8),
    topCountries: toCountItems(countries).slice(0, 8),
    topOccasions: toCountItems(occasions).slice(0, 8),
    topTags: toCountItems(tags).slice(0, 10),
    topDishes: topDishes.slice(0, 10),
    priceDistribution: toCountItems(prices),
    availableSpaces: [{ id: "personal", name: "Mi Mapa Personal", icon: "🏠" }],
    groupBreakdown: [],
    passport: {
      totalCountries: countryPassport.size,
      visitedCountries: Array.from(countryPassport.values()).filter((c) => c.visited > 0).length,
      totalCities: cityPassport.size,
      visitedCities: Array.from(cityPassport.values()).filter((c) => c.visited > 0).length,
      countries: Array.from(countryPassport.entries()).map(([name, val]) => ({
        name,
        flag: "🌍",
        ...val,
      })),
      cities: Array.from(cityPassport.entries()).map(([city, val]) => ({
        name: city,
        flag: "📍",
        ...val,
      })),
    },
    groupLeaderboard: null,
    wrapped: {
      year: targetYear,
      availableYears,
      uniquePlacesVisited: yearVisited.length,
      favoritesCount: yearFavorites.length,
      placesAdded: yearPlaces.length,
      commentsPosted: 0,
      ratingsCount: yearRated.length,
      topRatedPlace: yearTopRated
        ? { name: yearTopRated.name, city: yearTopRated.city, rating: yearTopRated.rating ?? 0 }
        : null,
      topCity: toCountItems(yearCities)[0]?.label ?? null,
      topOccasion: yearTopOcc
        ? { name: yearTopOcc.label, icon: yearTopOcc.icon || "🍽️", count: yearTopOcc.count }
        : null,
      topTag: yearTopTag ? { name: yearTopTag.label, count: yearTopTag.count } : null,
    },
  };
}

export async function getAdminStatsAction(): Promise<AdminStatsData> {
  throw new Error("Solo disponible en servidor");
}
