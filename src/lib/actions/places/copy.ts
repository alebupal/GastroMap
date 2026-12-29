import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLogs,
  occasions as occasionsTable,
  placeOccasions,
  places,
  placeTags,
  sharingGroupMembers,
  sharingGroups,
  tags,
  userPlaces,
  type Place,
} from "@/db/schema";
import {
  buildCopyName,
  matchPlaceIdentity,
  normalizeMapsUrlKey,
  type DuplicateMatchReason,
} from "@/lib/place-identity";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { buildScopeKey, getGroupMembership, getPlacePermissions } from "@/lib/workspace";
import { KNOWN_OCCASIONS } from "@/data/occasions";

export interface CopyTargetSpaceOption {
  value: string;
  label: string;
  icon: string;
}

export interface CopyConflictPreview {
  placeId: string;
  placeName: string;
  existingId: string;
  existingName: string;
  reason: DuplicateMatchReason;
}

export async function getCopyTargetSpacesImpl(): Promise<CopyTargetSpaceOption[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  if (currentUser.role === "admin") {
    const allGroups = await db
      .select({ id: sharingGroups.id, name: sharingGroups.name, icon: sharingGroups.icon })
      .from(sharingGroups);

    return [
      ...allGroups
        .sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }))
        .map((g) => ({ value: g.id, label: g.name, icon: g.icon || "🍻" })),
      { value: "personal", label: "Mi Mapa Personal", icon: "🏠" },
    ];
  }

  const [owned, memberAdmin] = await Promise.all([
    db
      .select({ id: sharingGroups.id, name: sharingGroups.name, icon: sharingGroups.icon })
      .from(sharingGroups)
      .where(eq(sharingGroups.ownerUserId, currentUser.id)),
    db
      .select({ id: sharingGroups.id, name: sharingGroups.name, icon: sharingGroups.icon })
      .from(sharingGroupMembers)
      .innerJoin(sharingGroups, eq(sharingGroupMembers.groupId, sharingGroups.id))
      .where(
        and(
          eq(sharingGroupMembers.userId, currentUser.id),
          eq(sharingGroupMembers.role, "admin")
        )
      ),
  ]);

  const map = new Map<string, CopyTargetSpaceOption>();
  for (const g of [...owned, ...memberAdmin]) {
    map.set(g.id, { value: g.id, label: g.name, icon: g.icon || "🍻" });
  }

  return [
    ...Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "es", { sensitivity: "base" })
    ),
    { value: "personal", label: "Mi Mapa Personal", icon: "🏠" },
  ];
}

async function resolveAdminCopyTarget(targetSpace: string, user: { id: string; role: string }) {
  if (!targetSpace || targetSpace === "personal") {
    return { groupId: null as string | null };
  }
  const [group] = await db
    .select({ id: sharingGroups.id })
    .from(sharingGroups)
    .where(eq(sharingGroups.id, targetSpace))
    .limit(1);
  if (!group) {
    return { error: "Grupo de destino no encontrado." };
  }
  if (user.role !== "admin") {
    const membership = await getGroupMembership(user.id, group.id);
    if (!membership.isGroupAdmin) {
      return { error: "Solo los administradores del grupo destino pueden copiar sitios en él." };
    }
  }
  return { groupId: group.id };
}

export async function previewCopyPlacesImpl(
  placeIds: string[],
  targetSpace: string
): Promise<{
  conflicts?: CopyConflictPreview[];
  validIds?: string[];
  error?: string;
}> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "Debes iniciar sesión." };

  const target = await resolveAdminCopyTarget(targetSpace, currentUser);
  if ("error" in target) return { error: target.error };

  const uniqueIds = Array.from(new Set(placeIds)).filter(Boolean);
  if (uniqueIds.length === 0) return { error: "No hay sitios seleccionados." };

  const sources = await db
    .select()
    .from(places)
    .where(and(inArray(places.id, uniqueIds), isNull(places.deletedAt)));

  const validSources: Place[] = [];
  for (const src of sources) {
    if (src.groupId === target.groupId) continue;
    const perms = await getPlacePermissions(currentUser, src);
    if (perms.canRead) validSources.push(src);
  }

  if (validSources.length === 0) {
    return { error: "Ninguno de los sitios seleccionados puede copiarse al espacio destino." };
  }

  const destPlaces = await db
    .select({
      id: places.id,
      name: places.name,
      city: places.city,
      address: places.address,
      latitude: places.latitude,
      longitude: places.longitude,
      mapsUrlKey: places.mapsUrlKey,
      googleMapsUrl: places.googleMapsUrl,
      googlePlaceId: places.googlePlaceId,
    })
    .from(places)
    .where(
      and(
        isNull(places.deletedAt),
        target.groupId
          ? eq(places.groupId, target.groupId)
          : and(isNull(places.groupId), eq(places.createdById, currentUser.id))
      )
    );

  const conflicts: CopyConflictPreview[] = [];
  for (const src of validSources) {
    for (const dest of destPlaces) {
      const reason = matchPlaceIdentity(src, dest);
      if (reason) {
        conflicts.push({
          placeId: src.id,
          placeName: src.name,
          existingId: dest.id,
          existingName: dest.name,
          reason,
        });
        break;
      }
    }
  }

  return {
    conflicts,
    validIds: validSources.map((s) => s.id),
  };
}

export async function bulkCopyPlacesImpl(
  items: Array<{
    placeId: string;
    strategy: "skip" | "replace" | "keep_both";
    conflictWithId?: string;
  }>,
  targetSpace: string,
  options?: { moveOriginals?: boolean }
): Promise<{
  success?: boolean;
  batchId?: string;
  copiedCount?: number;
  replacedCount?: number;
  skippedCount?: number;
  movedCount?: number;
  error?: string;
}> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "Debes iniciar sesión." };

  const target = await resolveAdminCopyTarget(targetSpace, currentUser);
  if ("error" in target) return { error: target.error };

  const targetGroupId = target.groupId;
  const targetScopeKey = buildScopeKey(targetGroupId, currentUser.id);
  const requestedIds = Array.from(new Set(items.map((i) => i.placeId))).filter(Boolean);
  if (requestedIds.length === 0) return { error: "No hay sitios seleccionados." };

  const sources = await db
    .select()
    .from(places)
    .where(and(inArray(places.id, requestedIds), isNull(places.deletedAt)));
  const sourceMap = new Map(sources.map((s) => [s.id, s]));

  const destPlaces = await db
    .select()
    .from(places)
    .where(
      and(
        isNull(places.deletedAt),
        targetGroupId
          ? eq(places.groupId, targetGroupId)
          : and(isNull(places.groupId), eq(places.createdById, currentUser.id))
      )
    );
  const existingNames = new Set(destPlaces.map((d) => d.name));
  const destMap = new Map(destPlaces.map((d) => [d.id, d]));

  const batchId = crypto.randomUUID();
  const createdIds: string[] = [];
  const replacedSnapshots: Array<{
    placeId: string;
    previous: {
      name: string;
      address: string | null;
      city: string | null;
      country: string | null;
      latitude: number | null;
      longitude: number | null;
      googleMapsUrl: string | null;
      mapsUrlKey: string | null;
      googlePlaceId: string | null;
      priceRange: string;
      notes: string | null;
      occasions: string[];
      tags: string[];
    };
  }> = [];

  let copiedCount = 0;
  let replacedCount = 0;
  let skippedCount = 0;
  const movedOriginalIds: string[] = [];

  for (const item of items) {
    const source = sourceMap.get(item.placeId);
    if (!source || source.groupId === targetGroupId) {
      skippedCount++;
      continue;
    }

    const perms = await getPlacePermissions(currentUser, source);
    if (!perms.canRead) {
      skippedCount++;
      continue;
    }

    if (item.strategy === "skip") {
      skippedCount++;
      continue;
    }

    const [srcOccs, srcTags, [myInteraction]] = await Promise.all([
      db.select().from(placeOccasions).where(eq(placeOccasions.placeId, source.id)),
      db.select().from(placeTags).where(eq(placeTags.placeId, source.id)),
      db
        .select()
        .from(userPlaces)
        .where(and(eq(userPlaces.placeId, source.id), eq(userPlaces.userId, currentUser.id)))
        .limit(1),
    ]);

    if (srcOccs.length > 0) {
      await db
        .insert(occasionsTable)
        .values(
          srcOccs.map((o) => {
            const cleanOcc = o.occasion.trim().toLowerCase();
            const known = KNOWN_OCCASIONS[cleanOcc];
            return {
              scopeKey: targetScopeKey,
              id: cleanOcc,
              name: known
                ? known.name
                : cleanOcc.charAt(0).toUpperCase() + cleanOcc.slice(1).replace(/[-_]/g, " "),
              icon: known ? known.icon : "🍽️",
            };
          })
        )
        .onConflictDoNothing();
    }

    if (srcTags.length > 0) {
      await db
        .insert(tags)
        .values(srcTags.map((t) => ({ scopeKey: targetScopeKey, id: t.tag, name: t.tag })))
        .onConflictDoNothing();
    }

    if (item.strategy === "replace" && item.conflictWithId && destMap.has(item.conflictWithId)) {
      const existing = destMap.get(item.conflictWithId)!;
      const [prevOccs, prevTags] = await Promise.all([
        db.select().from(placeOccasions).where(eq(placeOccasions.placeId, existing.id)),
        db.select().from(placeTags).where(eq(placeTags.placeId, existing.id)),
      ]);

      replacedSnapshots.push({
        placeId: existing.id,
        previous: {
          name: existing.name,
          address: existing.address,
          city: existing.city,
          country: existing.country,
          latitude: existing.latitude,
          longitude: existing.longitude,
          googleMapsUrl: existing.googleMapsUrl,
          mapsUrlKey: existing.mapsUrlKey,
          googlePlaceId: existing.googlePlaceId,
          priceRange: existing.priceRange,
          notes: existing.notes,
          occasions: prevOccs.map((o) => o.occasion),
          tags: prevTags.map((t) => t.tag),
        },
      });

      await db
        .update(places)
        .set({
          name: source.name,
          address: source.address,
          city: source.city,
          country: source.country,
          latitude: source.latitude,
          longitude: source.longitude,
          googleMapsUrl: source.googleMapsUrl,
          mapsUrlKey: source.mapsUrlKey || normalizeMapsUrlKey(source.googleMapsUrl),
          googlePlaceId: source.googlePlaceId,
          priceRange: source.priceRange,
          notes: source.notes,
          updatedAt: new Date(),
        })
        .where(eq(places.id, existing.id));

      await db.delete(placeOccasions).where(eq(placeOccasions.placeId, existing.id));
      if (srcOccs.length > 0) {
        await db.insert(placeOccasions).values(
          srcOccs.map((o) => ({ placeId: existing.id, occasion: o.occasion }))
        );
      }

      await db.delete(placeTags).where(eq(placeTags.placeId, existing.id));
      if (srcTags.length > 0) {
        await db.insert(placeTags).values(
          srcTags.map((t) => ({ placeId: existing.id, tag: t.tag }))
        );
      }

      replacedCount++;
      if (options?.moveOriginals && perms.canDelete) {
        await db
          .update(places)
          .set({ deletedAt: new Date(), updatedAt: new Date() })
          .where(eq(places.id, source.id));
        movedOriginalIds.push(source.id);
      }
      continue;
    }

    const hasConflict = Boolean(item.conflictWithId) || existingNames.has(source.name);
    const finalName = hasConflict ? buildCopyName(source.name, existingNames) : source.name;
    existingNames.add(finalName);

    const [copied] = await db
      .insert(places)
      .values({
        groupId: targetGroupId,
        name: finalName,
        address: source.address,
        city: source.city,
        country: source.country,
        latitude: source.latitude,
        longitude: source.longitude,
        googleMapsUrl: source.googleMapsUrl,
        mapsUrlKey: source.mapsUrlKey || normalizeMapsUrlKey(source.googleMapsUrl),
        googlePlaceId: source.googlePlaceId,
        priceRange: source.priceRange,
        notes: source.notes,
        communityPublished: targetGroupId !== null,
        isClosed: source.isClosed,
        createdById: currentUser.id,
      })
      .returning();

    if (srcOccs.length > 0) {
      await db.insert(placeOccasions).values(
        srcOccs.map((o) => ({ placeId: copied.id, occasion: o.occasion }))
      );
    }
    if (srcTags.length > 0) {
      await db.insert(placeTags).values(
        srcTags.map((t) => ({ placeId: copied.id, tag: t.tag }))
      );
    }
    if (myInteraction) {
      await db
        .insert(userPlaces)
        .values({
          userId: currentUser.id,
          placeId: copied.id,
          favorite: myInteraction.favorite,
          personalStatus: myInteraction.personalStatus,
          rating: myInteraction.rating,
          privateNotes: myInteraction.privateNotes,
        })
        .onConflictDoNothing();
    }

    createdIds.push(copied.id);
    copiedCount++;
    if (options?.moveOriginals && perms.canDelete) {
      await db
        .update(places)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(places.id, source.id));
      movedOriginalIds.push(source.id);
    }
  }

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: batchId,
    action: "places_bulk_copied",
    metadata: {
      batchId,
      targetSpace,
      targetGroupId,
      copiedCount,
      replacedCount,
      skippedCount,
      movedOriginalIds,
      createdIds,
      replacedSnapshots,
    },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return {
    success: true,
    batchId,
    copiedCount,
    replacedCount,
    skippedCount,
    movedCount: movedOriginalIds.length,
  };
}

export async function undoBulkCopyImpl(
  batchId: string
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [entry] = await db
    .select()
    .from(auditLogs)
    .where(and(eq(auditLogs.entityId, batchId), eq(auditLogs.action, "places_bulk_copied")))
    .limit(1);

  if (!entry) return { error: "No se encontró el lote de copia." };

  if (currentUser.role !== "admin" && entry.actorUserId !== currentUser.id) {
    return { error: "Solo quien realizó la copia o un superadministrador puede deshacerla." };
  }

  const ageMs = Date.now() - new Date(entry.createdAt).getTime();
  if (ageMs > 10 * 60 * 1000) {
    return { error: "El plazo de 10 minutos para deshacer esta copia ya ha expirado." };
  }

  const meta = (entry.metadata || {}) as {
    createdIds?: string[];
    movedOriginalIds?: string[];
    replacedSnapshots?: Array<{
      placeId: string;
      previous: {
        name: string;
        address: string | null;
        city: string | null;
        country: string | null;
        latitude: number | null;
        longitude: number | null;
        googleMapsUrl: string | null;
        mapsUrlKey: string | null;
        googlePlaceId: string | null;
        priceRange: string;
        notes: string | null;
        occasions: string[];
        tags: string[];
      };
    }>;
  };

  if (meta.movedOriginalIds && meta.movedOriginalIds.length > 0) {
    await db
      .update(places)
      .set({ deletedAt: null, updatedAt: new Date() })
      .where(inArray(places.id, meta.movedOriginalIds));
  }

  if (meta.createdIds && meta.createdIds.length > 0) {
    await db
      .update(places)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(inArray(places.id, meta.createdIds));
  }

  if (meta.replacedSnapshots && meta.replacedSnapshots.length > 0) {
    for (const snap of meta.replacedSnapshots) {
      await db
        .update(places)
        .set({
          name: snap.previous.name,
          address: snap.previous.address,
          city: snap.previous.city,
          country: snap.previous.country,
          latitude: snap.previous.latitude,
          longitude: snap.previous.longitude,
          googleMapsUrl: snap.previous.googleMapsUrl,
          mapsUrlKey: snap.previous.mapsUrlKey,
          googlePlaceId: snap.previous.googlePlaceId,
          priceRange: snap.previous.priceRange,
          notes: snap.previous.notes,
          updatedAt: new Date(),
        })
        .where(eq(places.id, snap.placeId));

      await db.delete(placeOccasions).where(eq(placeOccasions.placeId, snap.placeId));
      if (snap.previous.occasions.length > 0) {
        await db.insert(placeOccasions).values(
          snap.previous.occasions.map((occ) => ({ placeId: snap.placeId, occasion: occ }))
        );
      }

      await db.delete(placeTags).where(eq(placeTags.placeId, snap.placeId));
      if (snap.previous.tags.length > 0) {
        await db.insert(placeTags).values(
          snap.previous.tags.map((tag) => ({ placeId: snap.placeId, tag }))
        );
      }
    }
  }

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: batchId,
    action: "places_bulk_copy_undone",
    metadata: { batchId },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
}
