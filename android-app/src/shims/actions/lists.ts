import type {
  ListEditorData,
  ListPlaceItemDetail,
  PublicGuideData,
  UserPlaceListSummary,
} from "../../../../../src/lib/actions/lists";
import {
  getLocalLists,
  getLocalOccasions,
  getLocalPlaces,
  getLocalTags,
  newLocalId,
  resolveListDetailItems,
  saveLocalLists,
  type LocalListRecord,
} from "../../local/localStore";

export type {
  ListEditorData,
  ListPlaceItemDetail,
  PublicGuideData,
  UserPlaceListSummary,
};

function toSummary(record: LocalListRecord): UserPlaceListSummary {
  const { items, ...rest } = record;
  const safeItems = Array.isArray(items) ? items : [];
  return {
    ...rest,
    groupId: rest.groupId ?? null,
    isPublic: false,
    shareSlug: null,
    isAuto: Boolean(rest.isAuto),
    filterCriteria: rest.filterCriteria ?? null,
    placesCount: safeItems.length,
    placeIds: safeItems.map((i) => i.placeId),
    canManage: true,
    createdAt: rest.createdAt ?? rest.updatedAt ?? new Date(),
    updatedAt: rest.updatedAt ?? new Date(),
  };
}

export async function getMyListsAction(): Promise<UserPlaceListSummary[]> {
  return getLocalLists().map(toSummary);
}

export async function getListItemsAction(listId: string): Promise<ListPlaceItemDetail[]> {
  const list = getLocalLists().find((l) => l.id === listId);
  return list ? resolveListDetailItems(list) : [];
}

export async function getListEditorDataAction(_listId: string): Promise<ListEditorData | null> {
  const places = getLocalPlaces();
  const occasions = getLocalOccasions();
  const tags = getLocalTags().map((t) => t.name);
  const citiesSet = new Set<string>();
  const countriesSet = new Set<string>();
  for (const p of places) {
    if (p.city?.trim()) citiesSet.add(p.city.trim());
    if (p.country?.trim()) countriesSet.add(p.country.trim());
  }
  return {
    candidates: places.map((p) => ({
      id: p.id,
      name: p.name,
      city: p.city ?? null,
      country: p.country ?? null,
      address: p.address ?? null,
      priceRange: p.priceRange || "€€",
      occasions: Array.isArray(p.occasions) ? p.occasions : [],
      tags: Array.isArray(p.tags) ? p.tags : [],
    })),
    occasions: occasions.map((o) => ({ id: o.id, name: o.name, icon: o.icon })),
    tags,
    cities: Array.from(citiesSet).sort(),
    countries: Array.from(countriesSet).sort(),
  };
}

export async function createListAction(input: {
  name: string;
  description?: string;
  icon?: string;
  isPublic?: boolean;
  isAuto?: boolean;
  filterCriteria?: UserPlaceListSummary["filterCriteria"];
  placeIds?: string[];
}) {
  const name = input.name.trim();
  if (!name) return { error: "El nombre es obligatorio." };

  const now = new Date();
  const nowIso = now.toISOString();
  const initialIds = Array.isArray(input.placeIds) ? input.placeIds : [];
  const created: LocalListRecord = {
    id: newLocalId(),
    groupId: null,
    name,
    description: input.description?.trim() || null,
    icon: input.icon || "bookmark",
    isPublic: false,
    shareSlug: null,
    isAuto: Boolean(input.isAuto),
    filterCriteria: input.filterCriteria ?? null,
    placesCount: initialIds.length,
    placeIds: initialIds,
    canManage: true,
    createdAt: now,
    updatedAt: now,
    items: initialIds.map((placeId, position) => ({
      placeId,
      position,
      dayLabel: null,
      stopNote: null,
      addedAt: nowIso,
    })),
  };

  saveLocalLists([created, ...getLocalLists()]);
  return { success: true, list: toSummary(created) };
}

export async function updateListAction(
  listId: string,
  input: Partial<{
    name: string;
    description: string | null;
    icon: string;
    isPublic: boolean;
    isAuto: boolean;
    filterCriteria: UserPlaceListSummary["filterCriteria"];
  }>
) {
  let updatedList: UserPlaceListSummary | null = null;
  const next = getLocalLists().map((l) => {
    if (l.id !== listId) return l;
    const merged: LocalListRecord = {
      ...l,
      name: input.name?.trim() || l.name,
      description: input.description !== undefined ? input.description : l.description,
      icon: input.icon ?? l.icon,
      isPublic: false,
      isAuto: input.isAuto ?? l.isAuto,
      filterCriteria:
        input.filterCriteria !== undefined ? input.filterCriteria : l.filterCriteria,
      canManage: true,
      placeIds: (l.items || []).map((i) => i.placeId),
      updatedAt: new Date(),
    };
    updatedList = toSummary(merged);
    return merged;
  });
  saveLocalLists(next);
  return updatedList ? { success: true, list: updatedList } : { error: "Lista no encontrada" };
}

export async function deleteListAction(listId: string) {
  saveLocalLists(getLocalLists().filter((l) => l.id !== listId));
  return { success: true };
}

export async function duplicateListAction(listId: string) {
  const source = getLocalLists().find((l) => l.id === listId);
  if (!source) return { error: "Lista no encontrada" };
  const now = new Date();
  const copy: LocalListRecord = {
    ...source,
    id: newLocalId(),
    name: `${source.name} (copia)`,
    canManage: true,
    placeIds: (source.items || []).map((i) => i.placeId),
    createdAt: now,
    updatedAt: now,
  };
  saveLocalLists([copy, ...getLocalLists()]);
  return { success: true, list: toSummary(copy) };
}

export async function togglePlaceInListAction(listId: string, placeId: string) {
  const now = new Date().toISOString();
  let added = false;
  saveLocalLists(
    getLocalLists().map((l) => {
      if (l.id !== listId) return l;
      const safeItems = Array.isArray(l.items) ? l.items : [];
      const exists = safeItems.some((i) => i.placeId === placeId);
      const items = exists
        ? safeItems.filter((i) => i.placeId !== placeId)
        : [
            ...safeItems,
            { placeId, position: safeItems.length, dayLabel: null, stopNote: null, addedAt: now },
          ];
      added = !exists;
      return {
        ...l,
        items,
        placesCount: items.length,
        placeIds: items.map((i) => i.placeId),
        canManage: true,
        updatedAt: new Date(),
      };
    })
  );
  return { success: true, added };
}

export async function addPlacesToListAction(listId: string, placeIds: string[]) {
  const now = new Date().toISOString();
  saveLocalLists(
    getLocalLists().map((l) => {
      if (l.id !== listId) return l;
      const safeItems = Array.isArray(l.items) ? l.items : [];
      const existing = new Set(safeItems.map((i) => i.placeId));
      const extras = placeIds
        .filter((id) => !existing.has(id))
        .map((placeId, idx) => ({
          placeId,
          position: safeItems.length + idx,
          dayLabel: null,
          stopNote: null,
          addedAt: now,
        }));
      const items = [...safeItems, ...extras];
      return {
        ...l,
        items,
        placesCount: items.length,
        placeIds: items.map((i) => i.placeId),
        canManage: true,
        updatedAt: new Date(),
      };
    })
  );
  return { success: true };
}

export async function syncListPlacesAction(listId: string, placeIds: string[]) {
  const now = new Date().toISOString();
  saveLocalLists(
    getLocalLists().map((l) => {
      if (l.id !== listId) return l;
      const safeItems = Array.isArray(l.items) ? l.items : [];
      const prevMap = new Map(safeItems.map((i) => [i.placeId, i]));
      const items = placeIds.map((placeId, position) => {
        const prev = prevMap.get(placeId);
        return {
          placeId,
          position,
          dayLabel: prev?.dayLabel ?? null,
          stopNote: prev?.stopNote ?? null,
          addedAt: prev?.addedAt ?? now,
        };
      });
      return {
        ...l,
        items,
        placesCount: items.length,
        placeIds: items.map((i) => i.placeId),
        canManage: true,
        updatedAt: new Date(),
      };
    })
  );
  return { success: true };
}

export async function reorderListItemsAction(listId: string, orderedPlaceIds: string[]) {
  return syncListPlacesAction(listId, orderedPlaceIds);
}

export async function updateListItemMetaAction(
  listId: string,
  placeId: string,
  meta: { dayLabel?: string | null; stopNote?: string | null }
) {
  saveLocalLists(
    getLocalLists().map((l) => {
      if (l.id !== listId) return l;
      const safeItems = Array.isArray(l.items) ? l.items : [];
      const items = safeItems.map((i) =>
        i.placeId === placeId
          ? {
              ...i,
              dayLabel: meta.dayLabel !== undefined ? meta.dayLabel : i.dayLabel,
              stopNote: meta.stopNote !== undefined ? meta.stopNote : i.stopNote,
            }
          : i
      );
      return { ...l, items, updatedAt: new Date() };
    })
  );
  return { success: true };
}

export async function importPublicGuideToSpaceAction() {
  return { error: "Disponible en Modo Servidor" };
}
export async function importPublicGuidePlaceToSpaceAction() {
  return { error: "Disponible en Modo Servidor" };
}
