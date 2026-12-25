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

export async function getUserStatsAction(): Promise<UserStatsData> {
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

  const topOcc = toCountItems(occasions)[0];
  const topTag = toCountItems(tags)[0];
  const topRated = [...rated].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0];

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
      year: new Date().getFullYear(),
      availableYears: [new Date().getFullYear()],
      uniquePlacesVisited: visited.length,
      favoritesCount: favorites.length,
      placesAdded: places.length,
      commentsPosted: 0,
      ratingsCount: rated.length,
      topRatedPlace: topRated
        ? { name: topRated.name, city: topRated.city, rating: topRated.rating ?? 0 }
        : null,
      topCity: toCountItems(cities)[0]?.label ?? null,
      topOccasion: topOcc ? { name: topOcc.label, icon: topOcc.icon || "🍽️", count: topOcc.count } : null,
      topTag: topTag ? { name: topTag.label, count: topTag.count } : null,
    },
  };
}

export async function getAdminStatsAction(): Promise<AdminStatsData> {
  throw new Error("Solo disponible en servidor");
}
