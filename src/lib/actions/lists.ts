"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import {
  placeLists,
  placeListItems,
  placeListVotes,
  places,
  placeLocations,
  placeOccasions,
  placeTags,
  placeDishes,
  placeDishVotes,
  occasions,
  tags,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { buildScopeKey, getActiveWorkspace, getGroupMembership, getPlacePermissions } from "@/lib/workspace";
import {
  hasActiveListFilters,
  matchesListFilterCriteria,
  sanitizeListFilterCriteria,
  type ListFilterCriteria,
} from "@/lib/list-filters";
import { parseCityCountry, resolveFilterCity } from "@/lib/location";
import { normalizeMapsUrlKey } from "@/lib/place-identity";
import { normalizeSearchText } from "@/lib/search";
import { KNOWN_OCCASIONS } from "@/data/occasions";

async function buildOccasionNameMap(scopeKey?: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const [id, info] of Object.entries(KNOWN_OCCASIONS)) {
    map.set(id.toLowerCase(), info.name);
  }
  const rows = scopeKey
    ? await db
        .select({ id: occasions.id, name: occasions.name })
        .from(occasions)
        .where(eq(occasions.scopeKey, scopeKey))
    : await db.select({ id: occasions.id, name: occasions.name }).from(occasions);
  for (const r of rows) {
    if (r.name) map.set(r.id.toLowerCase(), r.name);
  }
  return map;
}

export interface UserPlaceListSummary {
  id: string;
  groupId: string | null;
  name: string;
  description: string | null;
  icon: string;
  isPublic: boolean;
  shareSlug: string | null;
  isAuto: boolean;
  filterCriteria: ListFilterCriteria | null;
  placesCount: number;
  placeIds: string[];
  canManage: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListPlaceItemDetail {
  itemId: string;
  placeId: string;
  position: number;
  dayLabel: string | null;
  note: string | null;
  name: string;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  priceRange: string;
  googleMapsUrl: string | null;
  notes: string | null;
  occasions: string[];
  tags: string[];
  topDishes?: string[];
}

export interface PublicGuideData {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  icon: string;
  shareSlug: string;
  isAuto: boolean;
  filterCriteria: ListFilterCriteria | null;
  authorName: string;
  authorUsername: string | null;
  updatedAt: Date;
  items: ListPlaceItemDetail[];
  occasionMap: Record<string, { name: string; icon: string }>;
  upvotesCount: number;
  userHasVoted: boolean;
}

function buildShareSlug(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString("hex");
  return base ? `${base}-${suffix}` : `guia-${suffix}`;
}

async function canManageList(
  userId: string,
  userRole: string,
  list: { ownerId: string; groupId: string | null }
): Promise<boolean> {
  if (userRole === "admin") return true;
  if (list.groupId) {
    const membership = await getGroupMembership(userId, list.groupId);
    // Haber creado la lista no basta: si ya no eres miembro del grupo pierdes el acceso.
    if (list.ownerId === userId) return membership.isMember;
    return membership.isGroupAdmin;
  }
  return list.ownerId === userId;
}

async function canReadList(
  userId: string,
  userRole: string,
  list: { ownerId: string; groupId: string | null }
): Promise<boolean> {
  if (userRole === "admin") return true;
  if (list.groupId) {
    const membership = await getGroupMembership(userId, list.groupId);
    return membership.isMember;
  }
  return list.ownerId === userId;
}

/**
 * Devuelve solo los IDs de sitios (no borrados) que pertenecen al MISMO espacio que la lista
 * (grupo de la lista, o mapa personal de su propietario). Evita insertar sitios ajenos en una lista.
 */
async function filterPlaceIdsInListSpace(
  list: { ownerId: string; groupId: string | null },
  placeIds: string[]
): Promise<string[]> {
  const ids = Array.from(new Set(placeIds.map((id) => id.trim()).filter(Boolean)));
  if (ids.length === 0) return [];
  const spaceFilter = list.groupId
    ? eq(places.groupId, list.groupId)
    : and(isNull(places.groupId), eq(places.createdById, list.ownerId));
  const rows = await db
    .select({ id: places.id })
    .from(places)
    .where(and(inArray(places.id, ids), isNull(places.deletedAt), spaceFilter));
  return rows.map((r) => r.id);
}

export async function getMyListsAction(): Promise<UserPlaceListSummary[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  const ws = await getActiveWorkspace();
  if (!ws) return [];

  const adminGroupIds = new Set(
    ws.myGroups.filter((g) => g.isOwner || g.myRole === "admin").map((g) => g.id)
  );

  let whereCond;
  if (ws.mode === "personal") {
    whereCond = and(isNull(placeLists.groupId), eq(placeLists.ownerId, currentUser.id));
  } else if (ws.mode === "group" && ws.groupId) {
    whereCond = eq(placeLists.groupId, ws.groupId);
  } else {
    const myGroupIds = ws.myGroups.map((g) => g.id);
    whereCond =
      myGroupIds.length > 0
        ? or(
            and(isNull(placeLists.groupId), eq(placeLists.ownerId, currentUser.id)),
            inArray(placeLists.groupId, myGroupIds)
          )
        : and(isNull(placeLists.groupId), eq(placeLists.ownerId, currentUser.id));
  }

  const lists = await db
    .select()
    .from(placeLists)
    .where(whereCond)
    .orderBy(desc(placeLists.updatedAt), desc(placeLists.createdAt));

  if (lists.length === 0) return [];

  const listIds = lists.map((l) => l.id);
  const items = await db
    .select({
      listId: placeListItems.listId,
      placeId: placeListItems.placeId,
    })
    .from(placeListItems)
    .innerJoin(places, eq(placeListItems.placeId, places.id))
    .where(and(inArray(placeListItems.listId, listIds), isNull(places.deletedAt)))
    .orderBy(asc(placeListItems.position), asc(placeListItems.createdAt));

  const map = new Map<string, string[]>();
  for (const row of items) {
    const arr = map.get(row.listId) || [];
    arr.push(row.placeId);
    map.set(row.listId, arr);
  }

  // Cargar dinámicamente los sitios de las autolistas activas agrupando por espacio
  const autoSpacePlaces = new Map<string, SpacePlaceWithMeta[]>();
  const autoLists = lists.filter((l) => l.isAuto && hasActiveListFilters(l.filterCriteria));
  if (autoLists.length > 0) {
    const uniqueSpaces = new Map<string, { groupId: string | null; ownerId: string }>();
    for (const l of autoLists) {
      const key = l.groupId ? `g:${l.groupId}` : `p:${l.ownerId}`;
      if (!uniqueSpaces.has(key)) {
        uniqueSpaces.set(key, { groupId: l.groupId ?? null, ownerId: l.ownerId });
      }
    }
    await Promise.all(
      Array.from(uniqueSpaces.entries()).map(async ([key, sp]) => {
        const rows = await loadSpacePlacesWithMeta(sp.groupId, sp.ownerId);
        autoSpacePlaces.set(key, rows);
      })
    );
  }

  return lists.map((l) => {
    let ids: string[];
    if (l.isAuto && hasActiveListFilters(l.filterCriteria)) {
      const key = l.groupId ? `g:${l.groupId}` : `p:${l.ownerId}`;
      const spacePlaces = autoSpacePlaces.get(key) || [];
      ids = spacePlaces
        .filter((p) => matchesListFilterCriteria(p, l.filterCriteria))
        .map((p) => p.id);
    } else {
      ids = map.get(l.id) || [];
    }

    const canManage =
      l.ownerId === currentUser.id ||
      currentUser.role === "admin" ||
      Boolean(l.groupId && adminGroupIds.has(l.groupId));
    return {
      id: l.id,
      groupId: l.groupId ?? null,
      name: l.name,
      description: l.description,
      icon: l.icon,
      isPublic: l.isPublic,
      shareSlug: l.shareSlug,
      isAuto: l.isAuto,
      filterCriteria: sanitizeListFilterCriteria(l.filterCriteria),
      placesCount: ids.length,
      placeIds: ids,
      canManage,
      createdAt: l.createdAt,
      updatedAt: l.updatedAt,
    };
  });
}

interface SpacePlaceWithMeta {
  id: string;
  name: string;
  city: string | null;
  country: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  priceRange: string;
  googleMapsUrl: string | null;
  notes: string | null;
  occasions: string[];
  tags: string[];
  topDishes?: string[];
}

async function loadSpacePlacesWithMeta(
  groupId: string | null,
  ownerId: string
): Promise<SpacePlaceWithMeta[]> {
  const spaceCond = groupId
    ? eq(places.groupId, groupId)
    : and(isNull(places.groupId), eq(places.createdById, ownerId));

  const rows = await db
    .select({
      id: places.id,
      name: places.name,
      city: places.city,
      country: places.country,
      address: places.address,
      latitude: places.latitude,
      longitude: places.longitude,
      priceRange: places.priceRange,
      googleMapsUrl: places.googleMapsUrl,
      notes: places.notes,
    })
    .from(places)
    .where(and(isNull(places.deletedAt), spaceCond))
    .orderBy(asc(places.name));

  if (rows.length === 0) return [];

  const placeIds = rows.map((r) => r.id);
  const [occRows, tagRows] = await Promise.all([
    db
      .select({ placeId: placeOccasions.placeId, occasionId: placeOccasions.occasion })
      .from(placeOccasions)
      .where(inArray(placeOccasions.placeId, placeIds)),
    db
      .select({ placeId: placeTags.placeId, tag: placeTags.tag })
      .from(placeTags)
      .where(inArray(placeTags.placeId, placeIds)),
  ]);

  const occMap = new Map<string, string[]>();
  for (const r of occRows) {
    const arr = occMap.get(r.placeId) || [];
    arr.push(r.occasionId);
    occMap.set(r.placeId, arr);
  }

  const tagMap = new Map<string, string[]>();
  for (const r of tagRows) {
    const arr = tagMap.get(r.placeId) || [];
    arr.push(r.tag);
    tagMap.set(r.placeId, arr);
  }

  return rows.map((r) => ({
    ...r,
    occasions: occMap.get(r.id) || [],
    tags: tagMap.get(r.id) || [],
  }));
}

function toListPlaceItemDetails(
  rows: SpacePlaceWithMeta[],
  occasionNameMap?: Map<string, string>
): ListPlaceItemDetail[] {
  return rows.map((p, idx) => ({
    itemId: p.id,
    placeId: p.id,
    position: idx,
    dayLabel: null,
    note: null,
    name: p.name,
    city: p.city,
    address: p.address,
    latitude: p.latitude,
    longitude: p.longitude,
    priceRange: p.priceRange,
    googleMapsUrl: p.googleMapsUrl,
    notes: p.notes,
    occasions: occasionNameMap
      ? p.occasions.map((id) => occasionNameMap.get(id.toLowerCase()) || id)
      : p.occasions,
    tags: p.tags,
  }));
}

export async function getListItemsAction(listId: string): Promise<ListPlaceItemDetail[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  const [list] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!list) return [];
  if (!(await canReadList(currentUser.id, currentUser.role, list))) return [];

  const scopeKey = buildScopeKey(list.groupId ?? null, list.ownerId);
  if (list.isAuto && hasActiveListFilters(list.filterCriteria)) {
    const [spacePlaces, occNameMap] = await Promise.all([
      loadSpacePlacesWithMeta(list.groupId ?? null, list.ownerId),
      buildOccasionNameMap(scopeKey),
    ]);
    const matching = spacePlaces.filter((p) => matchesListFilterCriteria(p, list.filterCriteria));
    return toListPlaceItemDetails(matching, occNameMap);
  }

  return loadListItemsWithMeta(list.id, scopeKey);
}

async function loadListItemsWithMeta(
  listId: string,
  scopeKey?: string
): Promise<ListPlaceItemDetail[]> {
  const rows = await db
    .select({
      itemId: placeListItems.id,
      placeId: places.id,
      position: placeListItems.position,
      dayLabel: placeListItems.dayLabel,
      note: placeListItems.note,
      name: places.name,
      city: places.city,
      address: places.address,
      latitude: places.latitude,
      longitude: places.longitude,
      priceRange: places.priceRange,
      googleMapsUrl: places.googleMapsUrl,
      notes: places.notes,
    })
    .from(placeListItems)
    .innerJoin(places, eq(placeListItems.placeId, places.id))
    .where(and(eq(placeListItems.listId, listId), isNull(places.deletedAt)))
    .orderBy(asc(placeListItems.position), asc(placeListItems.createdAt));

  if (rows.length === 0) return [];

  const placeIds = rows.map((r) => r.placeId);
  const [occRows, tagRows, occNameMap] = await Promise.all([
    db
      .select({ placeId: placeOccasions.placeId, occasionId: placeOccasions.occasion })
      .from(placeOccasions)
      .where(inArray(placeOccasions.placeId, placeIds)),
    db
      .select({ placeId: placeTags.placeId, tag: placeTags.tag })
      .from(placeTags)
      .where(inArray(placeTags.placeId, placeIds)),
    buildOccasionNameMap(scopeKey),
  ]);

  const occMap = new Map<string, string[]>();
  for (const r of occRows) {
    const arr = occMap.get(r.placeId) || [];
    arr.push(occNameMap.get(r.occasionId.toLowerCase()) || r.occasionId);
    occMap.set(r.placeId, arr);
  }

  const tagMap = new Map<string, string[]>();
  for (const r of tagRows) {
    const arr = tagMap.get(r.placeId) || [];
    arr.push(r.tag);
    tagMap.set(r.placeId, arr);
  }

  return rows.map((r) => ({
    ...r,
    occasions: occMap.get(r.placeId) || [],
    tags: tagMap.get(r.placeId) || [],
  }));
}

export async function createListAction(input: {
  name: string;
  description?: string;
  icon?: string;
  isPublic?: boolean;
  isAuto?: boolean;
  filterCriteria?: ListFilterCriteria | null;
  initialPlaceId?: string;
}) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para crear una lista." };
  }

  const cleanName = (input.name || "").trim();
  if (cleanName.length < 2) {
    return { error: "El nombre de la lista debe tener al menos 2 caracteres." };
  }

  const cleanDesc = (input.description || "").trim() || null;
  const cleanIcon = (input.icon || "bookmark").trim().slice(0, 32) || "bookmark";
  const isPublic = Boolean(input.isPublic);
  const shareSlug = isPublic ? buildShareSlug(cleanName) : null;
  const cleanCriteria = sanitizeListFilterCriteria(input.filterCriteria);
  const isAuto = Boolean(input.isAuto && cleanCriteria);

  let targetGroupId: string | null = null;
  if (input.initialPlaceId) {
    const [initPlace] = await db
      .select({ id: places.id, groupId: places.groupId, createdById: places.createdById })
      .from(places)
      .where(eq(places.id, input.initialPlaceId))
      .limit(1);
    if (!initPlace) {
      return { error: "Sitio no encontrado." };
    }
    const perms = await getPlacePermissions(currentUser, initPlace);
    if (!perms.canRead) {
      return { error: "No tienes acceso a ese sitio." };
    }
    targetGroupId = initPlace.groupId ?? null;
  } else {
    const ws = await getActiveWorkspace();
    targetGroupId = ws?.mode === "group" ? ws.groupId : null;
  }

  const [created] = await db
    .insert(placeLists)
    .values({
      ownerId: currentUser.id,
      groupId: targetGroupId,
      name: cleanName.slice(0, 120),
      description: cleanDesc,
      icon: cleanIcon,
      isPublic,
      shareSlug,
      isAuto,
      filterCriteria: cleanCriteria,
    })
    .returning();

  if (input.initialPlaceId && !isAuto) {
    await db
      .insert(placeListItems)
      .values({
        listId: created.id,
        placeId: input.initialPlaceId,
        position: 0,
      })
      .onConflictDoNothing();
  }

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place_list",
    entityId: created.id,
    action: "create",
    metadata: { name: created.name, isPublic: created.isPublic, isAuto: created.isAuto },
  });

  revalidatePath("/");
  return { success: true, list: created };
}

export async function updateListAction(
  listId: string,
  input: {
    name?: string;
    description?: string | null;
    icon?: string;
    isPublic?: boolean;
    isAuto?: boolean;
    filterCriteria?: ListFilterCriteria | null;
  }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [existing] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!existing || !(await canManageList(currentUser.id, currentUser.role, existing))) {
    return { error: "Lista no encontrada o sin permisos." };
  }

  const nextName =
    input.name !== undefined ? input.name.trim().slice(0, 120) : existing.name;
  if (nextName.length < 2) {
    return { error: "El nombre de la lista debe tener al menos 2 caracteres." };
  }

  const nextDesc =
    input.description !== undefined
      ? (input.description || "").trim() || null
      : existing.description;
  const nextIcon =
    input.icon !== undefined
      ? input.icon.trim().slice(0, 32) || "bookmark"
      : existing.icon;
  const nextPublic = input.isPublic !== undefined ? input.isPublic : existing.isPublic;
  const nextSlug =
    nextPublic && !existing.shareSlug ? buildShareSlug(nextName) : existing.shareSlug;
  const nextCriteria =
    input.filterCriteria !== undefined
      ? sanitizeListFilterCriteria(input.filterCriteria)
      : existing.filterCriteria;
  const nextAuto =
    input.isAuto !== undefined
      ? Boolean(input.isAuto && nextCriteria)
      : Boolean(existing.isAuto && nextCriteria);

  // Si pasa de autolista a lista manual, conservar los sitios actuales materializándolos en place_list_items
  if (existing.isAuto && !nextAuto && hasActiveListFilters(existing.filterCriteria)) {
    const spacePlaces = await loadSpacePlacesWithMeta(
      existing.groupId ?? null,
      existing.ownerId
    );
    const matched = spacePlaces.filter((p) =>
      matchesListFilterCriteria(p, existing.filterCriteria)
    );
    if (matched.length > 0) {
      await db
        .insert(placeListItems)
        .values(
          matched.map((p, idx) => ({
            listId,
            placeId: p.id,
            position: idx,
          }))
        )
        .onConflictDoNothing();
    }
  }

  const [updated] = await db
    .update(placeLists)
    .set({
      name: nextName,
      description: nextDesc,
      icon: nextIcon,
      isPublic: nextPublic,
      shareSlug: nextSlug,
      isAuto: nextAuto,
      filterCriteria: nextCriteria,
      updatedAt: new Date(),
    })
    .where(eq(placeLists.id, listId))
    .returning();

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place_list",
    entityId: listId,
    action: "list_updated",
    metadata: { name: nextName, isPublic: nextPublic },
  });

  if (existing.shareSlug) revalidatePath(`/guide/${existing.shareSlug}`);
  if (updated.shareSlug) revalidatePath(`/guide/${updated.shareSlug}`);
  revalidatePath("/");
  return { success: true, list: updated };
}

export async function regenerateListSlugAction(listId: string) {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [existing] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!existing || !(await canManageList(currentUser.id, currentUser.role, existing))) {
    return { error: "Lista no encontrada o sin permisos." };
  }

  const newSlug = buildShareSlug(existing.name);
  const [updated] = await db
    .update(placeLists)
    .set({
      shareSlug: newSlug,
      isPublic: true,
      updatedAt: new Date(),
    })
    .where(eq(placeLists.id, listId))
    .returning();

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place_list",
    entityId: listId,
    action: "list_updated",
    metadata: { name: existing.name, regeneratedSlug: true },
  });

  if (existing.shareSlug) revalidatePath(`/guide/${existing.shareSlug}`);
  revalidatePath(`/guide/${newSlug}`);
  return { success: true, shareSlug: updated.shareSlug };
}

export async function deleteListAction(listId: string) {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [existing] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!existing || !(await canManageList(currentUser.id, currentUser.role, existing))) {
    return { error: "Lista no encontrada o sin permisos." };
  }

  await db.delete(placeLists).where(eq(placeLists.id, listId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place_list",
    entityId: listId,
    action: "delete",
    metadata: { name: existing.name },
  });

  if (existing.shareSlug) revalidatePath(`/guide/${existing.shareSlug}`);
  revalidatePath("/");
  return { success: true };
}

export async function togglePlaceInListAction(listId: string, placeId: string) {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [list] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!list || !(await canManageList(currentUser.id, currentUser.role, list))) {
    return { error: "No tienes permisos para modificar esta lista." };
  }

  const [existing] = await db
    .select()
    .from(placeListItems)
    .where(and(eq(placeListItems.listId, listId), eq(placeListItems.placeId, placeId)))
    .limit(1);

  if (existing) {
    await db.delete(placeListItems).where(eq(placeListItems.id, existing.id));
    await db
      .update(placeLists)
      .set({ updatedAt: new Date() })
      .where(eq(placeLists.id, listId));
    if (list.shareSlug) revalidatePath(`/guide/${list.shareSlug}`);
    return { success: true, added: false };
  }

  const currentItems = await db
    .select({ position: placeListItems.position })
    .from(placeListItems)
    .where(eq(placeListItems.listId, listId));
  const maxPos = currentItems.reduce((acc, item) => Math.max(acc, item.position), -1);

  // Solo se pueden añadir sitios del mismo espacio que la lista.
  const [allowedPlaceId] = await filterPlaceIdsInListSpace(list, [placeId]);
  if (!allowedPlaceId) {
    return { error: "Ese sitio no pertenece al espacio de esta lista." };
  }

  await db.insert(placeListItems).values({
    listId,
    placeId,
    position: maxPos + 1,
  });

  await db
    .update(placeLists)
    .set({ updatedAt: new Date() })
    .where(eq(placeLists.id, listId));

  if (list.shareSlug) revalidatePath(`/guide/${list.shareSlug}`);
  return { success: true, added: true };
}

export interface ListCandidatePlace {
  id: string;
  name: string;
  city: string | null;
  address: string | null;
  priceRange: string;
}

/**
 * Añade varios establecimientos de golpe a una lista existente, omitiendo duplicados.
 */
export async function addPlacesToListAction(
  listId: string,
  placeIds: string[]
): Promise<{ success?: boolean; addedCount?: number; skippedCount?: number; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const uniqueIds = Array.from(new Set(placeIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { success: true, addedCount: 0, skippedCount: 0 };
  }

  const [list] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!list || !(await canManageList(currentUser.id, currentUser.role, list))) {
    return { error: "No tienes permisos para modificar esta lista." };
  }

  const allowedIds = await filterPlaceIdsInListSpace(list, uniqueIds);
  const existingItems = await db
    .select({
      placeId: placeListItems.placeId,
      position: placeListItems.position,
    })
    .from(placeListItems)
    .where(eq(placeListItems.listId, listId));

  const existingSet = new Set(existingItems.map((i) => i.placeId));
  let nextPos = existingItems.reduce((acc, item) => Math.max(acc, item.position), -1) + 1;

  const toInsert = allowedIds.filter((id) => !existingSet.has(id));
  if (toInsert.length > 0) {
    await db
      .insert(placeListItems)
      .values(
        toInsert.map((placeId) => ({
          listId,
          placeId,
          position: nextPos++,
        }))
      )
      .onConflictDoNothing();

    await db
      .update(placeLists)
      .set({ updatedAt: new Date() })
      .where(eq(placeLists.id, listId));
  }

  if (list.shareSlug) revalidatePath(`/guide/${list.shareSlug}`);
  revalidatePath("/");
  return {
    success: true,
    addedCount: toInsert.length,
    skippedCount: uniqueIds.length - toInsert.length,
  };
}

/**
 * Lista los establecimientos disponibles del mismo espacio que la lista para añadirlos por lote.
 */
export async function getListCandidatePlacesAction(
  listId: string
): Promise<ListCandidatePlace[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  const [list] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!list || !(await canReadList(currentUser.id, currentUser.role, list))) {
    return [];
  }

  const ws = await getActiveWorkspace();
  let spaceFilter;
  if (list.groupId) {
    spaceFilter = eq(places.groupId, list.groupId);
  } else if (ws && ws.myGroups.length > 0) {
    spaceFilter = or(
      and(isNull(places.groupId), eq(places.createdById, currentUser.id)),
      inArray(
        places.groupId,
        ws.myGroups.map((g) => g.id)
      )
    );
  } else {
    spaceFilter = and(isNull(places.groupId), eq(places.createdById, currentUser.id));
  }

  return db
    .select({
      id: places.id,
      name: places.name,
      city: places.city,
      address: places.address,
      priceRange: places.priceRange,
    })
    .from(places)
    .where(and(isNull(places.deletedAt), spaceFilter))
    .orderBy(asc(places.name));
}

export interface ListEditorData {
  candidates: Array<{
    id: string;
    name: string;
    city: string | null;
    country: string | null;
    address: string | null;
    priceRange: string;
    occasions: string[];
    tags: string[];
  }>;
  occasions: Array<{ id: string; name: string; icon: string }>;
  tags: string[];
  cities: string[];
  countries: string[];
}

/**
 * Sincroniza de una sola vez los sitios seleccionados de una lista manual (añade nuevos y quita desmarcados).
 */
export async function syncListPlacesAction(
  listId: string,
  desiredPlaceIds: string[]
): Promise<{ success?: boolean; addedCount?: number; removedCount?: number; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [list] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!list || !(await canManageList(currentUser.id, currentUser.role, list))) {
    return { error: "No tienes permisos para modificar esta lista." };
  }

  const desiredSet = new Set(
    await filterPlaceIdsInListSpace(
      list,
      desiredPlaceIds.map((id) => id.trim()).filter(Boolean)
    )
  );
  const existingItems = await db
    .select({
      id: placeListItems.id,
      placeId: placeListItems.placeId,
      position: placeListItems.position,
    })
    .from(placeListItems)
    .where(eq(placeListItems.listId, listId));

  const existingSet = new Set(existingItems.map((i) => i.placeId));
  const toRemoveIds = existingItems
    .filter((i) => !desiredSet.has(i.placeId))
    .map((i) => i.id);
  const toAddPlaceIds = Array.from(desiredSet).filter((id) => !existingSet.has(id));

  if (toRemoveIds.length > 0) {
    await db.delete(placeListItems).where(inArray(placeListItems.id, toRemoveIds));
  }

  if (toAddPlaceIds.length > 0) {
    let nextPos = existingItems.reduce((acc, item) => Math.max(acc, item.position), -1) + 1;
    await db
      .insert(placeListItems)
      .values(
        toAddPlaceIds.map((placeId) => ({
          listId,
          placeId,
          position: nextPos++,
        }))
      )
      .onConflictDoNothing();
  }

  if (toRemoveIds.length > 0 || toAddPlaceIds.length > 0) {
    await db
      .update(placeLists)
      .set({ updatedAt: new Date() })
      .where(eq(placeLists.id, listId));
  }

  if (list.shareSlug) revalidatePath(`/guide/${list.shareSlug}`);
  revalidatePath("/");
  return {
    success: true,
    addedCount: toAddPlaceIds.length,
    removedCount: toRemoveIds.length,
  };
}

/**
 * Carga todos los candidatos y taxonomías disponibles del espacio de una lista
 * para la tabla de edición masiva y el editor de filtros de autolista.
 */
export async function getListEditorDataAction(listId: string): Promise<ListEditorData | null> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return null;

  const [list] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!list || !(await canReadList(currentUser.id, currentUser.role, list))) {
    return null;
  }

  const scopeKey = buildScopeKey(list.groupId ?? null, list.ownerId);
  const [candidates, scopeOccasions] = await Promise.all([
    loadSpacePlacesWithMeta(list.groupId ?? null, list.ownerId),
    db
      .select({ id: occasions.id, name: occasions.name, icon: occasions.icon })
      .from(occasions)
      .where(eq(occasions.scopeKey, scopeKey)),
  ]);

  const tagsSet = new Set<string>();
  const citiesSet = new Set<string>();
  const countriesSet = new Set<string>();

  for (const p of candidates) {
    for (const t of p.tags) tagsSet.add(t);
    const c = resolveFilterCity(p.city, p.address, p.country);
    if (c) citiesSet.add(c);
    const co = p.country || parseCityCountry(p.city, p.address).country;
    if (co) countriesSet.add(co);
  }

  return {
    candidates: candidates.map((p) => ({
      id: p.id,
      name: p.name,
      city: p.city,
      country: p.country,
      address: p.address,
      priceRange: p.priceRange,
      occasions: p.occasions,
      tags: p.tags,
    })),
    occasions: scopeOccasions.sort((a, b) => a.name.localeCompare(b.name, "es")),
    tags: Array.from(tagsSet).sort((a, b) => a.localeCompare(b, "es")),
    cities: Array.from(citiesSet).sort((a, b) => a.localeCompare(b, "es")),
    countries: Array.from(countriesSet).sort((a, b) => a.localeCompare(b, "es")),
  };
}

export async function reorderListItemsAction(listId: string, orderedPlaceIds: string[]) {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [list] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!list || !(await canManageList(currentUser.id, currentUser.role, list))) {
    return { error: "No tienes permisos para modificar esta lista." };
  }

  await Promise.all(
    orderedPlaceIds.map((pid, idx) =>
      db
        .update(placeListItems)
        .set({ position: idx })
        .where(and(eq(placeListItems.listId, listId), eq(placeListItems.placeId, pid)))
    )
  );

  await db
    .update(placeLists)
    .set({ updatedAt: new Date() })
    .where(eq(placeLists.id, listId));

  if (list.shareSlug) revalidatePath(`/guide/${list.shareSlug}`);
  return { success: true };
}

/**
 * Consulta pública (sin login) de una guía compartible por su slug.
 * Solo expone datos públicos de los establecimientos (nunca emails ni notas privadas).
 */
export async function getPublicGuideBySlug(slug: string): Promise<PublicGuideData | null> {
  const cleanSlug = (slug || "").trim();
  if (!cleanSlug) return null;

  const [row] = await db
    .select({
      id: placeLists.id,
      ownerId: placeLists.ownerId,
      groupId: placeLists.groupId,
      name: placeLists.name,
      description: placeLists.description,
      icon: placeLists.icon,
      isPublic: placeLists.isPublic,
      shareSlug: placeLists.shareSlug,
      isAuto: placeLists.isAuto,
      filterCriteria: placeLists.filterCriteria,
      updatedAt: placeLists.updatedAt,
      authorName: users.name,
      authorUsername: users.username,
    })
    .from(placeLists)
    .innerJoin(users, eq(placeLists.ownerId, users.id))
    .where(and(eq(placeLists.shareSlug, cleanSlug), eq(placeLists.isPublic, true)))
    .limit(1);

  if (!row || !row.shareSlug) return null;

  const listScopeKey = buildScopeKey(row.groupId, row.ownerId);
  const isAutoActive = row.isAuto && hasActiveListFilters(row.filterCriteria);
  let currentUserId: string | null = null;
  try {
    const user = await getCurrentUser();
    currentUserId = user?.id ?? null;
  } catch {
    currentUserId = null;
  }

  const [items, allOccasions, voteRows] = await Promise.all([
    isAutoActive
      ? loadSpacePlacesWithMeta(row.groupId ?? null, row.ownerId).then((spacePlaces) =>
          toListPlaceItemDetails(
            spacePlaces.filter((p) => matchesListFilterCriteria(p, row.filterCriteria))
          )
        )
      : loadListItemsWithMeta(row.id),
    db.select().from(occasions).where(eq(occasions.scopeKey, listScopeKey)),
    db
      .select({ userId: placeListVotes.userId })
      .from(placeListVotes)
      .where(eq(placeListVotes.listId, row.id)),
  ]);

  const occasionMap: Record<string, { name: string; icon: string }> = {};
  for (const occ of allOccasions) {
    occasionMap[occ.id] = { name: occ.name, icon: occ.icon };
  }

  // Cargar top 3 platos estrella por parada (públicos, sin datos privados)
  const guidePlaceIds = Array.from(new Set(items.map((i) => i.placeId)));
  let enrichedItems = items;
  if (guidePlaceIds.length > 0) {
    const [dishRows, dishVoteRows] = await Promise.all([
      db
        .select({
          id: placeDishes.id,
          placeId: placeDishes.placeId,
          name: placeDishes.name,
          createdAt: placeDishes.createdAt,
        })
        .from(placeDishes)
        .where(inArray(placeDishes.placeId, guidePlaceIds)),
      db
        .select({ dishId: placeDishVotes.dishId })
        .from(placeDishVotes)
        .innerJoin(placeDishes, eq(placeDishVotes.dishId, placeDishes.id))
        .where(inArray(placeDishes.placeId, guidePlaceIds)),
    ]);
    const voteCountByDish = new Map<string, number>();
    for (const v of dishVoteRows) {
      voteCountByDish.set(v.dishId, (voteCountByDish.get(v.dishId) || 0) + 1);
    }
    const dishesByPlace = new Map<string, Array<{ name: string; votes: number; createdAt: Date }>>();
    for (const d of dishRows) {
      const list = dishesByPlace.get(d.placeId) || [];
      list.push({ name: d.name, votes: voteCountByDish.get(d.id) || 0, createdAt: d.createdAt });
      dishesByPlace.set(d.placeId, list);
    }
    enrichedItems = items.map((item) => {
      const top = (dishesByPlace.get(item.placeId) || [])
        .sort((a, b) => b.votes - a.votes || a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, 3)
        .map((d) => d.name);
      return top.length > 0 ? { ...item, topDishes: top } : item;
    });
  }

  return {
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    description: row.description,
    icon: row.icon,
    shareSlug: row.shareSlug,
    isAuto: isAutoActive,
    filterCriteria: isAutoActive ? sanitizeListFilterCriteria(row.filterCriteria) : null,
    authorName: row.authorName,
    authorUsername: row.authorUsername,
    updatedAt: row.updatedAt,
    items: enrichedItems,
    occasionMap,
    upvotesCount: voteRows.length,
    userHasVoted: currentUserId
      ? voteRows.some((v) => v.userId === currentUserId)
      : false,
  };
}

/**
 * Actualiza el día del itinerario y/o la nota de una parada dentro de una lista manual.
 */
export async function updateListItemMetaAction(
  listId: string,
  placeId: string,
  input: { dayLabel?: string | null; note?: string | null }
): Promise<{ success?: boolean; dayLabel?: string | null; note?: string | null; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para editar el itinerario." };
  }

  const [existing] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!existing || !(await canManageList(currentUser.id, currentUser.role, existing))) {
    return { error: "No tienes permisos para editar esta lista." };
  }

  const cleanDay = input.dayLabel?.trim().slice(0, 60) || null;
  const cleanNote = input.note?.trim().slice(0, 400) || null;

  await db
    .update(placeListItems)
    .set({
      dayLabel: cleanDay,
      note: cleanNote,
    })
    .where(and(eq(placeListItems.listId, listId), eq(placeListItems.placeId, placeId)));

  await db
    .update(placeLists)
    .set({ updatedAt: new Date() })
    .where(eq(placeLists.id, listId));

  revalidatePath("/");
  if (existing.shareSlug) {
    revalidatePath(`/guide/${existing.shareSlug}`);
  }
  return { success: true, dayLabel: cleanDay, note: cleanNote };
}

async function importGuideItemsToSpaceCore(params: {
  userId: string;
  targetGroupId: string | null;
  items: PublicGuideData["items"];
  occasionMap: PublicGuideData["occasionMap"];
}): Promise<{
  importedCount: number;
  skippedCount: number;
  resolvedListEntries: Array<{ placeId: string; dayLabel: string | null; note: string | null }>;
}> {
  const { userId, targetGroupId, items, occasionMap } = params;
  const existingRows = await db
    .select({
      id: places.id,
      name: places.name,
      mapsUrlKey: places.mapsUrlKey,
      googleMapsUrl: places.googleMapsUrl,
    })
    .from(places)
    .where(
      targetGroupId === null
        ? and(isNull(places.groupId), eq(places.createdById, userId), isNull(places.deletedAt))
        : and(eq(places.groupId, targetGroupId), isNull(places.deletedAt))
    );

  const existingIdByKey = new Map<string, string>();
  const existingIdByName = new Map<string, string>();
  for (const row of existingRows) {
    const key = row.mapsUrlKey || normalizeMapsUrlKey(row.googleMapsUrl);
    if (key && !existingIdByKey.has(key)) existingIdByKey.set(key, row.id);
    const normName = normalizeSearchText(row.name);
    if (normName && !existingIdByName.has(normName)) existingIdByName.set(normName, row.id);
  }

  // Cargar posibles sedes extra de los sitios origen en lote
  const sourcePlaceIds = Array.from(new Set(items.map((it) => it.placeId)));
  const sourceLocationsByPlace = new Map<
    string,
    Array<{
      label: string | null;
      city: string | null;
      country: string | null;
      address: string | null;
      latitude: number | null;
      longitude: number | null;
      googleMapsUrl: string | null;
    }>
  >();
  if (sourcePlaceIds.length > 0) {
    const extraLocs = await db
      .select({
        placeId: placeLocations.placeId,
        label: placeLocations.label,
        city: placeLocations.city,
        country: placeLocations.country,
        address: placeLocations.address,
        latitude: placeLocations.latitude,
        longitude: placeLocations.longitude,
        googleMapsUrl: placeLocations.googleMapsUrl,
      })
      .from(placeLocations)
      .where(inArray(placeLocations.placeId, sourcePlaceIds))
      .orderBy(asc(placeLocations.createdAt));

    for (const loc of extraLocs) {
      const bucket = sourceLocationsByPlace.get(loc.placeId) || [];
      bucket.push(loc);
      sourceLocationsByPlace.set(loc.placeId, bucket);
    }
  }

  const scopeKey = buildScopeKey(targetGroupId, userId);
  let importedCount = 0;
  let skippedCount = 0;
  const resolvedListEntries: Array<{
    placeId: string;
    dayLabel: string | null;
    note: string | null;
  }> = [];

  for (const item of items) {
    const urlKey = normalizeMapsUrlKey(item.googleMapsUrl);
    const normName = normalizeSearchText(item.name);
    const matchedId =
      (urlKey && existingIdByKey.get(urlKey)) ||
      (normName && existingIdByName.get(normName)) ||
      null;

    if (matchedId) {
      skippedCount++;
      resolvedListEntries.push({
        placeId: matchedId,
        dayLabel: item.dayLabel,
        note: item.note,
      });
      continue;
    }

    const parsedCountry = parseCityCountry(item.city, item.address).country;
    const [created] = await db
      .insert(places)
      .values({
        groupId: targetGroupId,
        name: item.name,
        address: item.address,
        city: item.city,
        country: parsedCountry,
        latitude: item.latitude,
        longitude: item.longitude,
        googleMapsUrl: item.googleMapsUrl,
        mapsUrlKey: urlKey,
        priceRange: item.priceRange || "???",
        notes: item.notes,
        communityPublished: targetGroupId !== null,
        isClosed: false,
        createdById: userId,
      })
      .returning();

    if (urlKey) existingIdByKey.set(urlKey, created.id);
    if (normName) existingIdByName.set(normName, created.id);

    const extraBranches = sourceLocationsByPlace.get(item.placeId) || [];
    if (extraBranches.length > 0) {
      await db.insert(placeLocations).values(
        extraBranches.map((loc) => ({
          placeId: created.id,
          label: loc.label,
          city: loc.city,
          country: loc.country,
          address: loc.address,
          latitude: loc.latitude,
          longitude: loc.longitude,
          googleMapsUrl: loc.googleMapsUrl,
          mapsUrlKey: normalizeMapsUrlKey(loc.googleMapsUrl),
        }))
      );
    }

    const uniqueOccs = Array.from(
      new Set((item.occasions || []).map((o) => o.trim().toLowerCase()).filter(Boolean))
    );
    if (uniqueOccs.length > 0) {
      await db
        .insert(occasions)
        .values(
          uniqueOccs.map((occId) => ({
            scopeKey,
            id: occId,
            name: occasionMap[occId]?.name || occId,
            icon: occasionMap[occId]?.icon || "🍽️",
          }))
        )
        .onConflictDoNothing();
      await db
        .insert(placeOccasions)
        .values(uniqueOccs.map((occ) => ({ placeId: created.id, occasion: occ })))
        .onConflictDoNothing();
    }

    const uniqueTags = Array.from(
      new Set((item.tags || []).map((tg) => tg.trim().toLowerCase()).filter(Boolean))
    );
    if (uniqueTags.length > 0) {
      await db
        .insert(tags)
        .values(uniqueTags.map((tg) => ({ scopeKey, id: tg, name: tg })))
        .onConflictDoNothing();
      await db
        .insert(placeTags)
        .values(uniqueTags.map((tg) => ({ placeId: created.id, tag: tg })))
        .onConflictDoNothing();
    }

    resolvedListEntries.push({
      placeId: created.id,
      dayLabel: item.dayLabel,
      note: item.note,
    });
    importedCount++;
  }

  return { importedCount, skippedCount, resolvedListEntries };
}

/**
 * Copia los locales de una guía pública al Mapa Personal o a un grupo del usuario autenticado,
 * omitiendo los duplicados ya existentes en el espacio destino.
 */
export async function importPublicGuideToSpaceAction(
  shareSlug: string,
  targetGroupId: string | null,
  options?: { createListCopy?: boolean }
): Promise<{
  importedCount?: number;
  skippedCount?: number;
  createdListId?: string;
  createdListName?: string;
  error?: string;
}> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para guardar esta guía." };
  }

  if (targetGroupId !== null) {
    const membership = await getGroupMembership(currentUser.id, targetGroupId);
    if (!membership.isMember && currentUser.role !== "admin") {
      return { error: "No perteneces al grupo destino seleccionado." };
    }
  }

  const guide = await getPublicGuideBySlug(shareSlug);
  if (!guide || guide.items.length === 0) {
    return { error: "La guía pública ya no está disponible o no tiene sitios." };
  }

  const { importedCount, skippedCount, resolvedListEntries } =
    await importGuideItemsToSpaceCore({
      userId: currentUser.id,
      targetGroupId,
      items: guide.items,
      occasionMap: guide.occasionMap,
    });

  let createdListId: string | undefined;
  let createdListName: string | undefined;
  if (options?.createListCopy && resolvedListEntries.length > 0) {
    const existingLists = await db
      .select({ name: placeLists.name })
      .from(placeLists)
      .where(
        targetGroupId === null
          ? and(isNull(placeLists.groupId), eq(placeLists.ownerId, currentUser.id))
          : eq(placeLists.groupId, targetGroupId)
      );
    const takenNames = new Set(existingLists.map((l) => l.name.toLowerCase()));
    let candidateName = guide.name.slice(0, 110);
    if (takenNames.has(candidateName.toLowerCase())) {
      const suffixed = `${guide.name.slice(0, 96)} (importada)`;
      candidateName = !takenNames.has(suffixed.toLowerCase())
        ? suffixed
        : `${guide.name.slice(0, 96)} (${Date.now().toString().slice(-4)})`;
    }

    const [copiedList] = await db
      .insert(placeLists)
      .values({
        ownerId: currentUser.id,
        groupId: targetGroupId,
        name: candidateName,
        description: guide.description,
        icon: guide.icon || "bookmark",
        isPublic: false,
        shareSlug: null,
        isAuto: false,
        filterCriteria: null,
      })
      .returning({ id: placeLists.id, name: placeLists.name });

    const seenPlaceIds = new Set<string>();
    const uniqueEntries = resolvedListEntries.filter((entry) => {
      if (seenPlaceIds.has(entry.placeId)) return false;
      seenPlaceIds.add(entry.placeId);
      return true;
    });

    if (uniqueEntries.length > 0) {
      await db
        .insert(placeListItems)
        .values(
          uniqueEntries.map((entry, idx) => ({
            listId: copiedList.id,
            placeId: entry.placeId,
            position: idx,
            dayLabel: entry.dayLabel,
            note: entry.note,
          }))
        )
        .onConflictDoNothing();
    }

    createdListId = copiedList.id;
    createdListName = copiedList.name;
  }

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "list",
    entityId: guide.id,
    action: "guide_imported",
    metadata: {
      shareSlug,
      targetGroupId,
      importedCount,
      skippedCount,
      createdListId: createdListId ?? null,
    },
  });

  revalidatePath("/");
  revalidatePath("/explore");
  return { importedCount, skippedCount, createdListId, createdListName };
}

/**
 * Copia un restaurante concreto de una guía pública al Mapa Personal o a un grupo
 * seleccionado por el usuario autenticado, detectando duplicados en el espacio destino.
 */
export async function importPublicGuidePlaceToSpaceAction(
  shareSlug: string,
  placeId: string,
  targetGroupId: string | null
): Promise<{
  imported?: boolean;
  skippedDuplicate?: boolean;
  placeName?: string;
  error?: string;
}> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para guardar este restaurante." };
  }

  if (targetGroupId !== null) {
    const membership = await getGroupMembership(currentUser.id, targetGroupId);
    if (!membership.isMember && currentUser.role !== "admin") {
      return { error: "No perteneces al grupo destino seleccionado." };
    }
  }

  const guide = await getPublicGuideBySlug(shareSlug);
  if (!guide || guide.items.length === 0) {
    return { error: "La guía pública ya no está disponible." };
  }

  const targetItem = guide.items.find((it) => it.placeId === placeId);
  if (!targetItem) {
    return { error: "El restaurante no forma parte de esta guía pública." };
  }

  const { importedCount, skippedCount } = await importGuideItemsToSpaceCore({
    userId: currentUser.id,
    targetGroupId,
    items: [targetItem],
    occasionMap: guide.occasionMap,
  });

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: placeId,
    action: "guide_place_imported",
    metadata: {
      shareSlug,
      targetGroupId,
      importedCount,
      skippedCount,
    },
  });

  revalidatePath("/");
  return {
    imported: importedCount > 0,
    skippedDuplicate: skippedCount > 0,
    placeName: targetItem.name,
  };
}

/**
 * Duplica una lista/itinerario existente (con sus paradas, días y notas si es manual,
 * o sus reglas de filtro si es autoalimentada). La copia se crea siempre como privada.
 */
export async function duplicateListAction(listId: string): Promise<{
  success?: boolean;
  listId?: string;
  error?: string;
}> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "No autenticado" };
  }

  const [source] = await db
    .select()
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!source) {
    return { error: "Lista no encontrada" };
  }

  const allowed = await canReadList(currentUser.id, currentUser.role, source);
  if (!allowed) {
    return { error: "No tienes acceso a esta lista" };
  }

  let targetGroupId: string | null = null;
  if (source.groupId) {
    const membership = await getGroupMembership(currentUser.id, source.groupId);
    if (membership.isMember || currentUser.role === "admin") {
      targetGroupId = source.groupId;
    }
  }

  const copyName = `${source.name} (copia)`.slice(0, 80);

  const [created] = await db
    .insert(placeLists)
    .values({
      ownerId: currentUser.id,
      groupId: targetGroupId,
      name: copyName,
      description: source.description,
      icon: source.icon,
      isPublic: false,
      shareSlug: null,
      isAuto: source.isAuto,
      filterCriteria: source.filterCriteria,
    })
    .returning();

  if (!source.isAuto) {
    const sourceItems = await db
      .select()
      .from(placeListItems)
      .where(eq(placeListItems.listId, source.id))
      .orderBy(asc(placeListItems.position), asc(placeListItems.createdAt));

    if (sourceItems.length > 0) {
      await db.insert(placeListItems).values(
        sourceItems.map((it) => ({
          listId: created.id,
          placeId: it.placeId,
          position: it.position,
          dayLabel: it.dayLabel,
          note: it.note,
        }))
      );
    }
  }

  revalidatePath("/");
  return { success: true, listId: created.id };
}
