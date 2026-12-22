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

export async function getMyListsAction(): Promise<UserPlaceListSummary[]> {
  return getLocalLists().map(({ items, ...summary }) => ({
    ...summary,
    placesCount: items.length,
  }));
}

export async function getListItemsAction(listId: string): Promise<ListPlaceItemDetail[]> {
  const list = getLocalLists().find((l) => l.id === listId);
  return list ? resolveListDetailItems(list) : [];
}

export async function getListEditorDataAction(listId: string): Promise<ListEditorData | null> {
  const list = getLocalLists().find((l) => l.id === listId);
  if (!list) return null;
  const places = getLocalPlaces();
  const memberIds = new Set(list.items.map((i) => i.placeId));
  return {
    list: { ...list, placesCount: list.items.length },
    memberPlaceIds: Array.from(memberIds),
    places: places.map((p) => ({
      id: p.id,
      name: p.name,
      city: p.city,
      priceRange: p.priceRange,
      occasions: p.occasions,
      tags: p.tags,
    })),
    occasions: getLocalOccasions(),
    tags: getLocalTags(),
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

  const now = new Date().toISOString();
  const initialIds = Array.isArray(input.placeIds) ? input.placeIds : [];
  const created: LocalListRecord = {
    id: newLocalId(),
    name,
    description: input.description?.trim() || null,
    icon: input.icon || "bookmark",
    isPublic: false,
    shareSlug: null,
    isAuto: Boolean(input.isAuto),
    filterCriteria: input.filterCriteria ?? null,
    placesCount: initialIds.length,
    groupId: null,
    groupName: null,
    groupIcon: null,
    updatedAt: new Date(),
    items: initialIds.map((placeId, position) => ({
      placeId,
      position,
      dayLabel: null,
      stopNote: null,
      addedAt: now,
    })),
  };

  saveLocalLists([created, ...getLocalLists()]);
  const { items: _, ...summary } = created;
  return { success: true, list: summary };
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
      updatedAt: new Date(),
    };
    const { items: _, ...summary } = merged;
    updatedList = { ...summary, placesCount: merged.items.length };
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
  const copy: LocalListRecord = {
    ...source,
    id: newLocalId(),
    name: `${source.name} (copia)`,
    updatedAt: new Date(),
  };
  saveLocalLists([copy, ...getLocalLists()]);
  const { items: _, ...summary } = copy;
  return { success: true, list: summary };
}

export async function togglePlaceInListAction(listId: string, placeId: string) {
  const now = new Date().toISOString();
  let added = false;
  saveLocalLists(
    getLocalLists().map((l) => {
      if (l.id !== listId) return l;
      const exists = l.items.some((i) => i.placeId === placeId);
      const items = exists
        ? l.items.filter((i) => i.placeId !== placeId)
        : [...l.items, { placeId, position: l.items.length, dayLabel: null, stopNote: null, addedAt: now }];
      added = !exists;
      return { ...l, items, placesCount: items.length, updatedAt: new Date() };
    })
  );
  return { success: true, added };
}

export async function addPlacesToListAction(listId: string, placeIds: string[]) {
  const now = new Date().toISOString();
  saveLocalLists(
    getLocalLists().map((l) => {
      if (l.id !== listId) return l;
      const existing = new Set(l.items.map((i) => i.placeId));
      const extras = placeIds
        .filter((id) => !existing.has(id))
        .map((placeId, idx) => ({
          placeId,
          position: l.items.length + idx,
          dayLabel: null,
          stopNote: null,
          addedAt: now,
        }));
      const items = [...l.items, ...extras];
      return { ...l, items, placesCount: items.length, updatedAt: new Date() };
    })
  );
  return { success: true };
}

export async function syncListPlacesAction(listId: string, placeIds: string[]) {
  const now = new Date().toISOString();
  saveLocalLists(
    getLocalLists().map((l) => {
      if (l.id !== listId) return l;
      const prevMap = new Map(l.items.map((i) => [i.placeId, i]));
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
      return { ...l, items, placesCount: items.length, updatedAt: new Date() };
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
      const items = l.items.map((i) =>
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
