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
  return readJson<PlaceWithDetails[]>(STORAGE_KEYS.PLACES, []);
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
