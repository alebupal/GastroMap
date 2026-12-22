import type { PlaceWithDetails } from "../../../src/lib/actions/places";
import type { UserPlaceListSummary, ListPlaceItemDetail } from "../../../src/lib/actions/lists";
import type { SavedFilterItem } from "../../../src/lib/actions/saved-filters";
import type { PlaceDishItem } from "../../../src/lib/dishes";
import { KNOWN_OCCASIONS } from "../../../src/data/occasions";

const STORAGE_KEYS = {
  PLACES: "gastromap_local_v2_places",
  LISTS: "gastromap_local_v2_lists",
  FILTERS: "gastromap_local_v2_saved_filters",
  OCCASIONS: "gastromap_local_v2_occasions",
  TAGS: "gastromap_local_v2_tags",
  DISHES: "gastromap_local_v2_dishes",
  TRASH: "gastromap_local_v2_trash",
} as const;

export interface LocalListRecord extends UserPlaceListSummary {
  items: Array<{
    placeId: string;
    position: number;
    dayLabel: string | null;
    stopNote: string | null;
    addedAt: string;
  }>;
}

export interface LocalOccasion {
  id: string;
  name: string;
  icon: string;
}

export interface LocalTag {
  id: string;
  name: string;
}

export function emitLocalUpdate() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("gastromap:local-updated"));
  }
}

export function newLocalId(): string {
  if (typeof window !== "undefined" && window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  const buf = new Uint32Array(2);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(buf);
  }
  return `loc_${Date.now()}_${buf[0].toString(36)}${buf[1].toString(36)}`;
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Ignorar cuota excedida */
  }
}

export function getDefaultOccasions(): LocalOccasion[] {
  const baseKeys = ["desayuno", "tapear", "comer", "informal", "cafe", "copas", "cita", "grupos"];
  return baseKeys.map((id) => ({
    id,
    name: KNOWN_OCCASIONS[id].name,
    icon: KNOWN_OCCASIONS[id].icon,
  }));
}

export function getLocalOccasions(): LocalOccasion[] {
  const stored = readJson<LocalOccasion[] | null>(STORAGE_KEYS.OCCASIONS, null);
  if (stored && Array.isArray(stored) && stored.length > 0) return stored;
  const defaults = getDefaultOccasions();
  writeJson(STORAGE_KEYS.OCCASIONS, defaults);
  return defaults;
}

export function saveLocalOccasions(occasions: LocalOccasion[]) {
  writeJson(STORAGE_KEYS.OCCASIONS, occasions);
  emitLocalUpdate();
}

export function getLocalTags(): LocalTag[] {
  return readJson<LocalTag[]>(STORAGE_KEYS.TAGS, []);
}

export function saveLocalTags(tags: LocalTag[]) {
  writeJson(STORAGE_KEYS.TAGS, tags);
  emitLocalUpdate();
}

export function getLocalPlaces(): PlaceWithDetails[] {
  const raw = readJson<Array<Record<string, unknown>>>(STORAGE_KEYS.PLACES, []);
  const dishesMap = getLocalDishesMap();
  return raw.map((item) => {
    const p = item as unknown as PlaceWithDetails & {
      myStatus?: "pending" | "visited" | null;
      myRating?: number | null;
      myPrivateNotes?: string | null;
    };
    const rawOccs = Array.isArray(p.occasions) ? (p.occasions as unknown[]) : [];
    const occasions = rawOccs
      .map((o) => (typeof o === "string" ? o : (o as { id?: string })?.id || ""))
      .filter(Boolean);
    const rawTags = Array.isArray(p.tags) ? (p.tags as unknown[]) : [];
    const tags = rawTags
      .map((t) => (typeof t === "string" ? t : (t as { name?: string })?.name || ""))
      .filter(Boolean);
    const personalStatus = p.personalStatus ?? p.myStatus ?? "pending";
    const localDishes = dishesMap[p.id];
    const dishes = Array.isArray(p.dishes)
      ? p.dishes
      : Array.isArray(localDishes)
        ? localDishes.map((d) => ({
            id: d.id,
            name: d.name,
            normalizedName: d.normalizedName,
            votesCount: d.votesCount,
          }))
        : [];
    return {
      ...p,
      occasions,
      tags,
      personalStatus,
      rating: p.rating ?? p.myRating ?? null,
      privateNotes: p.privateNotes ?? p.myPrivateNotes ?? null,
      experienceStatus:
        p.experienceStatus ?? (personalStatus === "visited" ? "visited_by_me" : "untried"),
      dishes,
      canEdit: p.canEdit ?? true,
      canDelete: p.canDelete ?? true,
    };
  });
}

export function saveLocalPlaces(places: PlaceWithDetails[]) {
  writeJson(STORAGE_KEYS.PLACES, places);
  emitLocalUpdate();
}

export function getLocalTrash(): Array<PlaceWithDetails & { deletedAt: string }> {
  return readJson<Array<PlaceWithDetails & { deletedAt: string }>>(STORAGE_KEYS.TRASH, []);
}

export function saveLocalTrash(items: Array<PlaceWithDetails & { deletedAt: string }>) {
  writeJson(STORAGE_KEYS.TRASH, items);
  emitLocalUpdate();
}

export function getLocalLists(): LocalListRecord[] {
  return readJson<LocalListRecord[]>(STORAGE_KEYS.LISTS, []);
}

export function saveLocalLists(lists: LocalListRecord[]) {
  writeJson(STORAGE_KEYS.LISTS, lists);
  emitLocalUpdate();
}

export function getLocalSavedFilters(): SavedFilterItem[] {
  return readJson<SavedFilterItem[]>(STORAGE_KEYS.FILTERS, []);
}

export function saveLocalSavedFilters(filters: SavedFilterItem[]) {
  writeJson(STORAGE_KEYS.FILTERS, filters);
  emitLocalUpdate();
}

export function getLocalDishesMap(): Record<string, PlaceDishItem[]> {
  return readJson<Record<string, PlaceDishItem[]>>(STORAGE_KEYS.DISHES, {});
}

export function saveLocalDishesMap(map: Record<string, PlaceDishItem[]>) {
  writeJson(STORAGE_KEYS.DISHES, map);
  emitLocalUpdate();
}

export function resolveListDetailItems(list: LocalListRecord): ListPlaceItemDetail[] {
  const placesById = new Map(getLocalPlaces().map((p) => [p.id, p]));
  const result: ListPlaceItemDetail[] = [];
  list.items.forEach((item, index) => {
    const p = placesById.get(item.placeId);
    if (!p) return;
    result.push({
      itemId: `${list.id}:${p.id}`,
      placeId: p.id,
      name: p.name,
      city: p.city,
      address: p.address,
      latitude: p.latitude,
      longitude: p.longitude,
      priceRange: p.priceRange,
      googleMapsUrl: p.googleMapsUrl,
      position: item.position ?? index,
      dayLabel: item.dayLabel,
      stopNote: item.stopNote,
      addedAt: new Date(item.addedAt),
      occasions: p.occasions,
    });
  });
  return result;
}

export function seedLocalDemoPlaces(): number {
  const existing = getLocalPlaces();
  if (existing.length > 0) return 0;

  const occasions = getLocalOccasions();
  const validOccIds = new Set(occasions.map((o) => o.id));

  const demoData: Array<{
    name: string;
    city: string;
    country: string;
    address: string;
    lat: number;
    lng: number;
    price: PlaceWithDetails["priceRange"];
    occ: string;
    tags: string[];
    status: "pending" | "visited";
    rating: number | null;
    fav: boolean;
    dish?: string;
    note?: string;
  }> = [
    {
      name: "Brasa del Norte (Ejemplo)",
      city: "Madrid",
      country: "España",
      address: "Paseo de la Castellana, 74",
      lat: 40.4392,
      lng: -3.6908,
      price: "30-40 €",
      occ: "comer",
      tags: ["parrilla", "vinos"],
      status: "visited",
      rating: 9,
      fav: true,
      dish: "Chuletón de vaca madurada",
      note: "Reservar mesa junto a la ventana.",
    },
    {
      name: "La Barra del Puerto (Ejemplo)",
      city: "San Sebastián",
      country: "España",
      address: "Calle Fermín Calbetón, 24",
      lat: 43.3228,
      lng: -1.9845,
      price: "< 20 €",
      occ: "tapear",
      tags: ["pintxos", "barra"],
      status: "visited",
      rating: 8,
      fav: false,
      dish: "Gilda tradicional y txangurro",
    },
    {
      name: "Obrador Mañana (Ejemplo)",
      city: "Barcelona",
      country: "España",
      address: "Carrer d'Enric Granados, 51",
      lat: 41.3906,
      lng: 2.1566,
      price: "< 20 €",
      occ: "desayuno",
      tags: ["brunch", "cafe"],
      status: "pending",
      rating: null,
      fav: true,
      dish: "Croissant de pistacho",
    },
    {
      name: "Arrocería El Palmar (Ejemplo)",
      city: "Valencia",
      country: "España",
      address: "Plaza del Ayuntamiento, 12",
      lat: 39.4699,
      lng: -0.3763,
      price: "20-30 €",
      occ: "grupos",
      tags: ["arroz", "terraza"],
      status: "pending",
      rating: null,
      fav: false,
    },
    {
      name: "Patio de los Naranjos (Ejemplo)",
      city: "Sevilla",
      country: "España",
      address: "Calle Mateos Gago, 18",
      lat: 37.3861,
      lng: -5.9912,
      price: "20-30 €",
      occ: "cita",
      tags: ["patio", "tapas"],
      status: "visited",
      rating: 9,
      fav: true,
      dish: "Salmorejo con jamón ibérico",
    },
  ];

  const createdTags = [...getLocalTags()];
  const dishesMap = { ...getLocalDishesMap() };
  const createdPlaces: PlaceWithDetails[] = demoData.map((d) => {
    const id = newLocalId();
    for (const name of d.tags) {
      if (!createdTags.some((t) => t.name === name)) {
        createdTags.push({ id: newLocalId(), name });
      }
    }
    const dishId = d.dish ? newLocalId() : "";
    if (d.dish) {
      dishesMap[id] = [
        {
          id: dishId,
          placeId: id,
          name: d.dish,
          normalizedName: d.dish.toLowerCase(),
          createdById: "local-user",
          createdByName: "Yo (Local)",
          createdAt: new Date().toISOString(),
          votesCount: 1,
          hasMyVote: true,
        },
      ];
    }
    return {
      id,
      name: d.name,
      description: null,
      address: d.address,
      city: d.city,
      country: d.country,
      latitude: d.lat,
      longitude: d.lng,
      priceRange: d.price,
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lng}`,
      isClosed: false,
      createdById: "local-user",
      createdByName: "Yo (Local)",
      createdByUsername: "local",
      groupId: null,
      groupName: null,
      groupIcon: null,
      createdAt: new Date(),
      occasions: validOccIds.has(d.occ) ? [d.occ] : [],
      tags: d.tags,
      extraLocations: [],
      personalStatus: d.status,
      rating: d.rating,
      privateNotes: d.note ?? null,
      experienceStatus: d.status === "visited" ? "visited_by_me" : "untried",
      isFavorite: d.fav,
      groupRatingAvg: null,
      groupRatingsCount: 0,
      commentsCount: 0,
      dishes: d.dish
        ? [
            {
              id: dishId,
              name: d.dish,
              normalizedName: d.dish.toLowerCase(),
              votesCount: 1,
            },
          ]
        : [],
      canEdit: true,
      canDelete: true,
    };
  });

  saveLocalTags(createdTags);
  saveLocalDishesMap(dishesMap);
  saveLocalPlaces(createdPlaces);
  return createdPlaces.length;
}
