import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  groupPollOptions,
  placeComments,
  placeDishes,
  placeDishVotes,
  placeListItems,
  placeLocations,
  placeOccasions,
  places,
  placeTags,
  userPlaces,
  type Place,
} from "@/db/schema";
import {
  hasSameNormalizedPlaceName,
  haversineMeters,
  isLocationAlreadyPresent,
  matchPlaceIdentity,
  normalizeMapsUrlKey,
  type DuplicateMatchReason,
} from "@/lib/place-identity";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { getPlacePermissions } from "@/lib/workspace";

export interface PotentialDuplicate {
  id: string;
  name: string;
  city: string | null;
  address: string | null;
  priceRange: string;
  distanceMeters: number | null;
  locationsCount?: number;
  reasonCode: DuplicateMatchReason;
  reason: string;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MATCH_REASON_LABELS: Record<DuplicateMatchReason, string> = {
  google_place_id: "Mismo identificador de Maps",
  maps_url: "Mismo enlace de Maps",
  name_and_address: "Mismo nombre y dirección",
  name_and_distance: "Mismo nombre y ubicación cercana",
  name_and_city: "Mismo nombre y ciudad",
  same_name: "Mismo nombre o franquicia",
  nearby: "Ubicación muy cercana (< 120 m)",
};

export interface SpaceCandidateMatch {
  id: string;
  name: string;
  city: string | null;
  address: string | null;
  priceRange: string;
  distanceMeters: number | null;
  locationsCount: number;
  reasonCode: DuplicateMatchReason;
  reason: string;
  priority: number;
}

/**
 * Evalúa coincidencias de identidad, nombre/franquicia o cercanía (< 120 m)
 * frente a todos los locales activos del espacio y todas sus sedes adicionales (`place_locations`).
 */
export async function findSpaceCandidateMatches(params: {
  targetGroupId: string | null;
  ownerUserIdForPersonal: string;
  name?: string;
  address?: string | null;
  city?: string | null;
  googleMapsUrl?: string | null;
  mapsUrlKey?: string | null;
  googlePlaceId?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}): Promise<SpaceCandidateMatch[]> {
  const cleanName = (params.name || "").trim();
  const normalizedName = cleanName ? normalizeText(cleanName) : "";
  const cleanUrlKey = params.mapsUrlKey ?? normalizeMapsUrlKey(params.googleMapsUrl);
  const cleanPlaceId = (params.googlePlaceId || "").trim() || null;
  const hasCoords =
    typeof params.latitude === "number" &&
    typeof params.longitude === "number" &&
    !isNaN(params.latitude) &&
    !isNaN(params.longitude);

  if (normalizedName.length < 3 && !hasCoords && !cleanUrlKey && !cleanPlaceId) {
    return [];
  }

  const accessible = await db
    .select({
      id: places.id,
      name: places.name,
      city: places.city,
      address: places.address,
      priceRange: places.priceRange,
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
        params.targetGroupId
          ? eq(places.groupId, params.targetGroupId)
          : and(isNull(places.groupId), eq(places.createdById, params.ownerUserIdForPersonal))
      )
    );

  if (accessible.length === 0) return [];

  const placeIds = accessible.map((p) => p.id);
  const extraLocRows = await db
    .select({
      placeId: placeLocations.placeId,
      city: placeLocations.city,
      address: placeLocations.address,
      latitude: placeLocations.latitude,
      longitude: placeLocations.longitude,
      mapsUrlKey: placeLocations.mapsUrlKey,
      googleMapsUrl: placeLocations.googleMapsUrl,
      googlePlaceId: placeLocations.googlePlaceId,
    })
    .from(placeLocations)
    .where(inArray(placeLocations.placeId, placeIds));

  const extraLocsByPlaceId = new Map<string, typeof extraLocRows>();
  for (const loc of extraLocRows) {
    const bucket = extraLocsByPlaceId.get(loc.placeId) || [];
    bucket.push(loc);
    extraLocsByPlaceId.set(loc.placeId, bucket);
  }

  const REASON_PRIORITY: Record<DuplicateMatchReason, number> = {
    google_place_id: 1,
    maps_url: 2,
    name_and_address: 3,
    name_and_distance: 4,
    name_and_city: 5,
    same_name: 6,
    nearby: 7,
  };

  const matches: SpaceCandidateMatch[] = [];

  for (const p of accessible) {
    const extraLocs = extraLocsByPlaceId.get(p.id) || [];
    const endpoints = [
      p,
      ...extraLocs.map((loc) => ({
        id: p.id,
        name: p.name,
        city: loc.city,
        address: loc.address,
        latitude: loc.latitude,
        longitude: loc.longitude,
        mapsUrlKey: loc.mapsUrlKey,
        googleMapsUrl: loc.googleMapsUrl,
        googlePlaceId: loc.googlePlaceId,
      })),
    ];

    let bestIdentityReason: DuplicateMatchReason | null = null;
    let minDistanceMeters: number | null = null;

    for (const endpoint of endpoints) {
      if (hasCoords && endpoint.latitude != null && endpoint.longitude != null) {
        const d = haversineMeters(
          params.latitude!,
          params.longitude!,
          endpoint.latitude,
          endpoint.longitude
        );
        if (minDistanceMeters === null || d < minDistanceMeters) {
          minDistanceMeters = d;
        }
      }

      const reason = matchPlaceIdentity(
        {
          name: cleanName,
          address: params.address,
          city: params.city,
          latitude: hasCoords ? params.latitude! : null,
          longitude: hasCoords ? params.longitude! : null,
          googleMapsUrl: params.googleMapsUrl,
          mapsUrlKey: cleanUrlKey,
          googlePlaceId: cleanPlaceId,
        },
        endpoint
      );

      if (
        reason &&
        (!bestIdentityReason || REASON_PRIORITY[reason] < REASON_PRIORITY[bestIdentityReason])
      ) {
        bestIdentityReason = reason;
      }
    }

    const pNorm = normalizeText(p.name);
    const sameBrandOrSubstring =
      cleanName.length >= 2 &&
      (hasSameNormalizedPlaceName(cleanName, p.name) ||
        (normalizedName.length >= 4 &&
          (pNorm.includes(normalizedName) || normalizedName.includes(pNorm))));
    const proximityMatch = minDistanceMeters !== null && minDistanceMeters <= 120;

    const reasonCode: DuplicateMatchReason | null =
      bestIdentityReason ??
      (sameBrandOrSubstring ? "same_name" : proximityMatch ? "nearby" : null);

    if (!reasonCode) continue;

    const roundedDist = minDistanceMeters !== null ? Math.round(minDistanceMeters) : null;
    const summaryParts = [MATCH_REASON_LABELS[reasonCode]];
    if (roundedDist !== null && reasonCode !== "nearby") {
      summaryParts.push(`A ${roundedDist} m`);
    } else if (roundedDist !== null) {
      summaryParts[0] = `A ${roundedDist} m`;
    }

    matches.push({
      id: p.id,
      name: p.name,
      city: p.city,
      address: p.address,
      priceRange: p.priceRange,
      distanceMeters: roundedDist,
      locationsCount: 1 + extraLocs.length,
      reasonCode,
      reason: summaryParts.join(" • "),
      priority: REASON_PRIORITY[reasonCode],
    });
  }

  return matches
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        (a.distanceMeters ?? 999999) - (b.distanceMeters ?? 999999)
    )
    .slice(0, 5);
}

async function mergeSinglePlaceIntoPrimary(
  primaryPlaceId: string,
  duplicate: Place,
  keepAddressAsBranch: boolean
): Promise<Place | null> {
  const duplicatePlaceId = duplicate.id;
  return db.transaction(async (tx) => {
    const [primary] = await tx
      .select()
      .from(places)
      .where(eq(places.id, primaryPlaceId))
      .limit(1);
    if (!primary) return null;

    await tx
      .update(placeComments)
      .set({ placeId: primaryPlaceId })
      .where(eq(placeComments.placeId, duplicatePlaceId));

    // Migrar platos recomendados («Qué pedir») y votos sin duplicar por normalizedName
    const [primaryDishRows, dupDishRows] = await Promise.all([
      tx.select().from(placeDishes).where(eq(placeDishes.placeId, primaryPlaceId)),
      tx.select().from(placeDishes).where(eq(placeDishes.placeId, duplicatePlaceId)),
    ]);
    const primaryDishByNorm = new Map(primaryDishRows.map((d) => [d.normalizedName, d]));
    for (const dupDish of dupDishRows) {
      const existingDish = primaryDishByNorm.get(dupDish.normalizedName);
      if (!existingDish) {
        await tx
          .update(placeDishes)
          .set({ placeId: primaryPlaceId })
          .where(eq(placeDishes.id, dupDish.id));
        primaryDishByNorm.set(dupDish.normalizedName, dupDish);
      } else {
        const dupVotes = await tx
          .select({ userId: placeDishVotes.userId })
          .from(placeDishVotes)
          .where(eq(placeDishVotes.dishId, dupDish.id));
        if (dupVotes.length > 0) {
          await tx
            .insert(placeDishVotes)
            .values(dupVotes.map((v) => ({ dishId: existingDish.id, userId: v.userId })))
            .onConflictDoNothing();
        }
        await tx.delete(placeDishes).where(eq(placeDishes.id, dupDish.id));
      }
    }

    const [primaryUserRows, dupUserRows] = await Promise.all([
      tx.select().from(userPlaces).where(eq(userPlaces.placeId, primaryPlaceId)),
      tx.select().from(userPlaces).where(eq(userPlaces.placeId, duplicatePlaceId)),
    ]);

    const primaryByUser = new Map(primaryUserRows.map((r) => [r.userId, r]));

    for (const dupRow of dupUserRows) {
      const existing = primaryByUser.get(dupRow.userId);
      if (!existing) {
        await tx
          .update(userPlaces)
          .set({ placeId: primaryPlaceId, updatedAt: new Date() })
          .where(eq(userPlaces.id, dupRow.id));
      } else {
        const mergedFavorite = existing.favorite || dupRow.favorite;
        const mergedStatus =
          existing.personalStatus === "visited" || dupRow.personalStatus === "visited"
            ? "visited"
            : existing.personalStatus || dupRow.personalStatus;
        const mergedRating =
          existing.rating !== null && dupRow.rating !== null
            ? Math.max(existing.rating, dupRow.rating)
            : existing.rating ?? dupRow.rating;
        const mergedNotes =
          existing.privateNotes &&
          dupRow.privateNotes &&
          existing.privateNotes !== dupRow.privateNotes &&
          !existing.privateNotes.includes(dupRow.privateNotes)
            ? `${existing.privateNotes}\n---\n${dupRow.privateNotes}`
            : existing.privateNotes || dupRow.privateNotes;

        await tx
          .update(userPlaces)
          .set({
            favorite: mergedFavorite,
            personalStatus: mergedStatus,
            rating: mergedRating,
            privateNotes: mergedNotes,
            updatedAt: new Date(),
          })
          .where(eq(userPlaces.id, existing.id));

        await tx.delete(userPlaces).where(eq(userPlaces.id, dupRow.id));
      }
    }

    const [primaryOccs, dupOccs] = await Promise.all([
      tx.select().from(placeOccasions).where(eq(placeOccasions.placeId, primaryPlaceId)),
      tx.select().from(placeOccasions).where(eq(placeOccasions.placeId, duplicatePlaceId)),
    ]);
    const existingOccSet = new Set(primaryOccs.map((o) => o.occasion));
    const missingOccs = dupOccs
      .map((o) => o.occasion)
      .filter((occ) => !existingOccSet.has(occ));
    if (missingOccs.length > 0) {
      await tx.insert(placeOccasions).values(
        Array.from(new Set(missingOccs)).map((occ) => ({
          placeId: primaryPlaceId,
          occasion: occ,
        }))
      );
    }

    const [primaryTags, dupTags] = await Promise.all([
      tx.select().from(placeTags).where(eq(placeTags.placeId, primaryPlaceId)),
      tx.select().from(placeTags).where(eq(placeTags.placeId, duplicatePlaceId)),
    ]);
    const existingTagSet = new Set(primaryTags.map((t) => t.tag));
    const missingTags = dupTags
      .map((t) => t.tag)
      .filter((t) => !existingTagSet.has(t));
    if (missingTags.length > 0) {
      await tx.insert(placeTags).values(
        Array.from(new Set(missingTags)).map((t) => ({
          placeId: primaryPlaceId,
          tag: t,
        }))
      );
    }

    const [primaryListRows, dupListRows, primaryPollRows, dupPollRows] = await Promise.all([
      tx.select().from(placeListItems).where(eq(placeListItems.placeId, primaryPlaceId)),
      tx.select().from(placeListItems).where(eq(placeListItems.placeId, duplicatePlaceId)),
      tx.select().from(groupPollOptions).where(eq(groupPollOptions.placeId, primaryPlaceId)),
      tx.select().from(groupPollOptions).where(eq(groupPollOptions.placeId, duplicatePlaceId)),
    ]);

    const primaryListIds = new Set(primaryListRows.map((i) => i.listId));
    for (const item of dupListRows) {
      if (!primaryListIds.has(item.listId)) {
        primaryListIds.add(item.listId);
        await tx
          .update(placeListItems)
          .set({ placeId: primaryPlaceId })
          .where(eq(placeListItems.id, item.id));
      }
    }

    const primaryPollIds = new Set(primaryPollRows.map((o) => o.pollId));
    for (const opt of dupPollRows) {
      if (!primaryPollIds.has(opt.pollId)) {
        primaryPollIds.add(opt.pollId);
        await tx
          .update(groupPollOptions)
          .set({ placeId: primaryPlaceId })
          .where(eq(groupPollOptions.id, opt.id));
      }
    }

    const [primaryLocs, dupLocs] = await Promise.all([
      tx.select().from(placeLocations).where(eq(placeLocations.placeId, primaryPlaceId)),
      tx.select().from(placeLocations).where(eq(placeLocations.placeId, duplicatePlaceId)),
    ]);

    if (keepAddressAsBranch) {
      const knownLocations = [primary, ...primaryLocs];
      for (const loc of dupLocs) {
        if (!isLocationAlreadyPresent(knownLocations, loc)) {
          knownLocations.push(loc);
          await tx
            .update(placeLocations)
            .set({ placeId: primaryPlaceId })
            .where(eq(placeLocations.id, loc.id));
        } else {
          await tx.delete(placeLocations).where(eq(placeLocations.id, loc.id));
        }
      }

      const dupHasLocationData = Boolean(
        duplicate.address ||
          duplicate.city ||
          (duplicate.latitude != null && duplicate.longitude != null)
      );
      if (dupHasLocationData && !isLocationAlreadyPresent(knownLocations, duplicate)) {
        const branchLabel =
          duplicate.name.trim() && duplicate.name.trim() !== primary.name.trim()
            ? duplicate.name.trim().slice(0, 120)
            : duplicate.city || null;
        await tx.insert(placeLocations).values({
          placeId: primaryPlaceId,
          label: branchLabel,
          address: duplicate.address,
          city: duplicate.city,
          country: duplicate.country,
          latitude: duplicate.latitude,
          longitude: duplicate.longitude,
          googleMapsUrl: duplicate.googleMapsUrl,
          mapsUrlKey: duplicate.mapsUrlKey,
          googlePlaceId: duplicate.googlePlaceId,
        });
      }
    } else {
      const knownLocations = [primary, ...primaryLocs];
      for (const loc of dupLocs) {
        if (!isLocationAlreadyPresent(knownLocations, loc)) {
          knownLocations.push(loc);
          await tx
            .update(placeLocations)
            .set({ placeId: primaryPlaceId })
            .where(eq(placeLocations.id, loc.id));
        }
      }
    }

    const combinedPublicNotes =
      primary.notes &&
      duplicate.notes &&
      primary.notes !== duplicate.notes &&
      !primary.notes.includes(duplicate.notes)
        ? `${primary.notes}\n---\n${duplicate.notes}`
        : primary.notes || duplicate.notes;

    const [updatedPrimary] = await tx
      .update(places)
      .set({
        address: primary.address || duplicate.address,
        city: primary.city || duplicate.city,
        country: primary.country || duplicate.country,
        latitude: primary.latitude ?? duplicate.latitude,
        longitude: primary.longitude ?? duplicate.longitude,
        googleMapsUrl: primary.googleMapsUrl || duplicate.googleMapsUrl,
        isClosed: keepAddressAsBranch ? primary.isClosed : primary.isClosed || duplicate.isClosed,
        priceRange:
          primary.priceRange === "???" && duplicate.priceRange !== "???"
            ? duplicate.priceRange
            : primary.priceRange,
        notes: combinedPublicNotes,
        updatedAt: new Date(),
      })
      .where(eq(places.id, primaryPlaceId))
      .returning();

    await tx.delete(placeListItems).where(eq(placeListItems.placeId, duplicatePlaceId));
    await tx.delete(groupPollOptions).where(eq(groupPollOptions.placeId, duplicatePlaceId));
    await tx.delete(placeLocations).where(eq(placeLocations.placeId, duplicatePlaceId));
    await tx.delete(placeOccasions).where(eq(placeOccasions.placeId, duplicatePlaceId));
    await tx.delete(placeTags).where(eq(placeTags.placeId, duplicatePlaceId));
    await tx.delete(places).where(eq(places.id, duplicatePlaceId));

    return updatedPrimary ?? primary;
  });
}

export async function mergePlacesImpl(
  primaryPlaceId: string,
  duplicatePlaceId: string,
  options?: { keepAddressAsBranch?: boolean }
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "No autorizado." };
  }

  if (!primaryPlaceId || !duplicatePlaceId || primaryPlaceId === duplicatePlaceId) {
    return { error: "Debes seleccionar dos establecimientos distintos." };
  }

  const [[primary], [duplicate]] = await Promise.all([
    db.select().from(places).where(eq(places.id, primaryPlaceId)).limit(1),
    db.select().from(places).where(eq(places.id, duplicatePlaceId)).limit(1),
  ]);

  if (!primary || !duplicate) {
    return { error: "Uno de los establecimientos seleccionados no existe." };
  }

  if (primary.deletedAt != null || duplicate.deletedAt != null) {
    return { error: "No se pueden fusionar establecimientos que estén en la papelera." };
  }

  if (primary.groupId !== duplicate.groupId) {
    return {
      error: "Solo se pueden agrupar o fusionar establecimientos que pertenezcan al mismo espacio o grupo.",
    };
  }

  if (primary.groupId === null && primary.createdById !== duplicate.createdById) {
    return {
      error: "Solo se pueden agrupar o fusionar establecimientos que pertenezcan al mismo mapa personal.",
    };
  }

  const [primaryPerms, duplicatePerms] = await Promise.all([
    getPlacePermissions(currentUser, primary),
    getPlacePermissions(currentUser, duplicate),
  ]);
  const canManageSpace = primary.groupId
    ? primaryPerms.isGroupAdmin || currentUser.role === "admin"
    : primary.createdById === currentUser.id || currentUser.role === "admin";
  if (!canManageSpace || !duplicatePerms.canDelete) {
    return { error: "Solo los administradores del espacio pueden agrupar o fusionar establecimientos." };
  }

  const keepAddressAsBranch = Boolean(options?.keepAddressAsBranch);
  await mergeSinglePlaceIntoPrimary(primaryPlaceId, duplicate, keepAddressAsBranch);

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: primaryPlaceId,
    action: keepAddressAsBranch ? "place_grouped" : "place_merged",
    metadata: {
      primaryName: primary.name,
      mergedDuplicateId: duplicatePlaceId,
      mergedDuplicateName: duplicate.name,
      keepAddressAsBranch,
      groupId: primary.groupId,
    },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
}

export async function mergeMultiplePlacesImpl(
  primaryPlaceId: string,
  sourcePlaceIds: string[],
  options?: { keepAddressAsBranch?: boolean; finalName?: string }
): Promise<{ success?: boolean; mergedCount?: number; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "No autorizado." };
  }

  const uniqueSourceIds = Array.from(new Set(sourcePlaceIds)).filter(
    (id) => Boolean(id) && id !== primaryPlaceId
  );
  if (!primaryPlaceId || uniqueSourceIds.length === 0) {
    return { error: "Debes seleccionar al menos dos establecimientos distintos." };
  }

  const allIds = [primaryPlaceId, ...uniqueSourceIds];
  const rows = await db.select().from(places).where(inArray(places.id, allIds));
  const byId = new Map(rows.map((r) => [r.id, r]));

  const primary = byId.get(primaryPlaceId);
  if (!primary || primary.deletedAt != null) {
    return { error: "La ficha principal seleccionada no existe o está en la papelera." };
  }

  const sourceRows: Place[] = [];
  for (const sid of uniqueSourceIds) {
    const src = byId.get(sid);
    if (!src || src.deletedAt != null) {
      return { error: "Uno de los establecimientos seleccionados no existe o está en la papelera." };
    }
    if (src.groupId !== primary.groupId || (primary.groupId === null && src.createdById !== primary.createdById)) {
      return {
        error: "Solo se pueden agrupar o fusionar establecimientos que pertenezcan al mismo espacio o grupo.",
      };
    }
    sourceRows.push(src);
  }

  const primaryPerms = await getPlacePermissions(currentUser, primary);
  const canManageSpace = primary.groupId
    ? primaryPerms.isGroupAdmin || currentUser.role === "admin"
    : primary.createdById === currentUser.id || currentUser.role === "admin";
  if (!canManageSpace) {
    return { error: "Solo los administradores del espacio pueden agrupar o fusionar establecimientos." };
  }

  const keepAddressAsBranch = options?.keepAddressAsBranch !== false;
  for (const src of sourceRows) {
    await mergeSinglePlaceIntoPrimary(primaryPlaceId, src, keepAddressAsBranch);
  }

  const trimmedFinalName = (options?.finalName || "").trim().slice(0, 150);
  if (trimmedFinalName && trimmedFinalName !== primary.name) {
    await db
      .update(places)
      .set({ name: trimmedFinalName, updatedAt: new Date() })
      .where(eq(places.id, primaryPlaceId));
  }

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: primaryPlaceId,
    action: keepAddressAsBranch ? "places_batch_grouped" : "places_batch_merged",
    metadata: {
      primaryName: primary.name,
      finalName: trimmedFinalName || primary.name,
      mergedIds: uniqueSourceIds,
      mergedNames: sourceRows.map((s) => s.name),
      mergedCount: uniqueSourceIds.length,
      keepAddressAsBranch,
      groupId: primary.groupId,
    },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true, mergedCount: uniqueSourceIds.length };
}
