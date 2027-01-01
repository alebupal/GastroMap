import { normalizeDishName, type PlaceDishItem } from "../../../../src/lib/dishes";
import {
  getLocalDishesMap,
  getLocalPlaces,
  newLocalId,
  saveLocalDishesMap,
  saveLocalPlaces,
} from "../../local/localStore";

export type { PlaceDishItem };

function syncPlaceDishSummary(placeId: string, dishes: PlaceDishItem[]) {
  const sorted = [...dishes].sort((a, b) => b.votesCount - a.votesCount);
  saveLocalPlaces(
    getLocalPlaces().map((p) =>
      p.id === placeId
        ? {
            ...p,
            dishes: sorted.map((d) => ({
              id: d.id,
              name: d.name,
              normalizedName: normalizeDishName(d.name),
              votesCount: d.votesCount,
            })),
          }
        : p
    )
  );
}

export async function getPlaceDishesAction(placeId: string): Promise<PlaceDishItem[]> {
  const map = getLocalDishesMap();
  return map[placeId] ?? [];
}

export async function addPlaceDishAction(placeId: string, rawName: string) {
  const name = rawName.trim();
  if (name.length < 2) return { error: "Nombre demasiado corto." };

  const map = getLocalDishesMap();
  const list = [...(map[placeId] ?? [])];
  const normalizedName = normalizeDishName(name);
  const existing = list.find((d) => normalizeDishName(d.name) === normalizedName);
  if (existing) {
    if (!existing.votedByMe) {
      existing.votesCount += 1;
      existing.votedByMe = true;
      saveLocalDishesMap({ ...map, [placeId]: list });
      syncPlaceDishSummary(placeId, list);
    }
    return { success: true, alreadyExisted: true, dish: existing, dishes: list };
  }

  const created: PlaceDishItem = {
    id: newLocalId(),
    placeId,
    name,
    createdById: "local-user",
    authorName: "Yo (Local)",
    createdAt: new Date().toISOString(),
    votesCount: 1,
    votedByMe: true,
  };
  list.push(created);
  saveLocalDishesMap({ ...map, [placeId]: list });
  syncPlaceDishSummary(placeId, list);
  return { success: true, alreadyExisted: false, dish: created, dishes: list };
}

export async function togglePlaceDishVoteAction(dishId: string) {
  const map = getLocalDishesMap();
  for (const [placeId, list] of Object.entries(map)) {
    const idx = list.findIndex((d) => d.id === dishId);
    if (idx !== -1) {
      const next = [...list];
      const item = next[idx];
      const nextVoted = !item.votedByMe;
      next[idx] = {
        ...item,
        votedByMe: nextVoted,
        votesCount: Math.max(0, item.votesCount + (nextVoted ? 1 : -1)),
      };
      saveLocalDishesMap({ ...map, [placeId]: next });
      syncPlaceDishSummary(placeId, next);
      return { success: true };
    }
  }
  return { error: "Plato no encontrado" };
}

export async function deletePlaceDishAction(dishId: string) {
  const map = getLocalDishesMap();
  for (const [placeId, list] of Object.entries(map)) {
    const filtered = list.filter((d) => d.id !== dishId);
    if (filtered.length !== list.length) {
      saveLocalDishesMap({ ...map, [placeId]: filtered });
      syncPlaceDishSummary(placeId, filtered);
      return { success: true };
    }
  }
  return { error: "Plato no encontrado" };
}
