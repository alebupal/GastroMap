"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq, asc, desc, and, or, isNull, isNotNull, sql, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import { runMigrations } from "@/db/migrate";
import {
  places,
  placeLocations,
  placeMatchDismissals,
  placeOccasions,
  occasions as occasionsTable,
  placeTags,
  tags,
  users,
  userPlaces,
  placeComments,
  placeDishes,
  placeDishVotes,
  placeListItems,
  groupPollOptions,
  quickPlaceNotes,
  sharingGroups,
  sharingGroupMembers,
  auditLogs,
  type Place,
  type PlaceLocation,
} from "@/db/schema";
import {
  normalizeMapsUrlKey,
  matchPlaceIdentity,
  hasSameNormalizedPlaceName,
  isLocationAlreadyPresent,
  haversineMeters,
  buildCopyName,
  canonicalPairIds,
  type DuplicateMatchReason,
  type PlaceMatchDismissalKind,
} from "@/lib/place-identity";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import {
  ACTIVE_SPACE_COOKIE,
  buildScopeKey,
  getActiveWorkspace,
  getGroupMembership,
  getPlacePermissions,
} from "@/lib/workspace";
import { KNOWN_OCCASIONS } from "@/data/occasions";
import {
  resolveGoogleMapsDetails,
  parseGoogleMapsUrl,
  parseAppleMapsUrl,
  parseRawCoordinates,
  isAppleMapsUrl,
  suggestOccasionsFromMetadata,
  looksLikeStreetAddress,
  buildCanonicalGoogleMapsUrl,
  isValidGoogleMapsUrl,
  extractFirstUrl,
} from "@/lib/maps";
import { resolvePlacesLookup } from "@/lib/places-api";
import {
  searchAddressNominatim,
  searchAddressWithFallback,
  reverseGeocodeNominatim,
  type GeocodingResult,
  type SearchAddressOptions,
} from "@/lib/geocoding";
import { parseCityCountry } from "@/lib/location";
import { signPlaceShareToken } from "@/lib/share-token";
import {
  getTrashPlacesImpl,
  restorePlaceImpl,
  purgePlaceImpl,
  type TrashPlaceItem,
} from "./places/trash";
import {
  getDismissedPlaceMatchesForPlacesImpl,
  dismissPlaceHealthMatchesImpl,
  restorePlaceHealthMatchImpl,
  type DismissedPlaceMatch,
} from "./places/health-matches";
import {
  addPlaceLocationImpl,
  deletePlaceLocationImpl,
  promotePlaceLocationImpl,
} from "./places/locations";
import {
  getCopyTargetSpacesImpl,
  previewCopyPlacesImpl,
  bulkCopyPlacesImpl,
  undoBulkCopyImpl,
  type CopyTargetSpaceOption,
  type CopyConflictPreview,
} from "./places/copy";
import {
  findSpaceCandidateMatches,
  mergePlacesImpl,
  mergeMultiplePlacesImpl,
  type PotentialDuplicate,
} from "./places/duplicates";
import {
  getCommunityUsersImpl,
  getAllPlacesImpl,
  type PlaceWithDetails,
  type CommunityUserSummary,
  type UserCoordinates,
} from "./places/queries";

export type {
  TrashPlaceItem,
  DismissedPlaceMatch,
  CopyTargetSpaceOption,
  CopyConflictPreview,
  PotentialDuplicate,
  PlaceWithDetails,
  CommunityUserSummary,
  UserCoordinates,
};

/**
 * Devuelve únicamente los integrantes activos del espacio actual (aislamiento v2):
 * - Modo grupo: solo miembros activos de ese grupo.
 * - Modo personal: lista vacía (mapa individual).
 * - Modo todos: miembros de los grupos a los que pertenece el usuario.
 */
export async function getCommunityUsers(
  explicitGroupId?: string | null
): Promise<CommunityUserSummary[]> {
  return getCommunityUsersImpl(explicitGroupId);
}

export interface DuplicateConflictInfo {
  id: string;
  name: string;
  city: string | null;
  address: string | null;
  priceRange: string;
  reason: DuplicateMatchReason;
  locationsCount?: number;
  distanceMeters?: number | null;
}

export interface CreatePlaceResult {
  success?: boolean;
  error?: string;
  placeId?: string;
  duplicateBlocked?: boolean;
  duplicates?: DuplicateConflictInfo[];
}

function validateSafeHttpUrl(raw: string | null | undefined): { url: string | null; invalid?: boolean } {
  const clean = (raw || "").trim();
  if (!clean) return { url: null };
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { url: null, invalid: true };
    }
    return { url: parsed.toString().slice(0, 1000) };
  } catch {
    return { url: null, invalid: true };
  }
}

export async function parseUrlAction(rawUrl: string, targetSpace?: string | null) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    throw new Error("No autorizado.");
  }

  const groupId =
    targetSpace && targetSpace !== "personal"
      ? targetSpace.replace(/^group:/, "")
      : null;
  if (groupId) {
    const membership = await getGroupMembership(currentUser.id, groupId);
    if (!membership.isMember) {
      throw new Error("No perteneces al grupo seleccionado.");
    }
  }

  const cleanTrimmed = (rawUrl || "").trim();
  const hasHttpUrl = /https?:\/\//i.test(cleanTrimmed);
  const rawCoords = !hasHttpUrl ? parseRawCoordinates(cleanTrimmed) : null;
  const isAppleLink = isAppleMapsUrl(rawUrl);

  const resolvedDetails = rawCoords
    ? { resolvedUrl: "" }
    : await resolveGoogleMapsDetails(rawUrl);

  const parsed = rawCoords
    ? {
        originalUrl: "",
        latitude: rawCoords.latitude,
        longitude: rawCoords.longitude,
      }
    : isAppleLink
      ? (() => {
          const origApple = parseAppleMapsUrl(extractFirstUrl(rawUrl));
          const resolvedApple = parseAppleMapsUrl(resolvedDetails.resolvedUrl);
          const resolvedGoogle = parseGoogleMapsUrl(resolvedDetails.resolvedUrl);
          return {
            originalUrl: origApple.originalUrl,
            name: resolvedApple.name || resolvedGoogle.name || origApple.name,
            address: resolvedApple.address || origApple.address,
            latitude:
              resolvedApple.latitude ?? resolvedGoogle.latitude ?? origApple.latitude,
            longitude:
              resolvedApple.longitude ?? resolvedGoogle.longitude ?? origApple.longitude,
          };
        })()
      : parseGoogleMapsUrl(resolvedDetails.resolvedUrl);

  let latitude = parsed.latitude ?? resolvedDetails.htmlLat;
  let longitude = parsed.longitude ?? resolvedDetails.htmlLng;
  let name = parsed.name || resolvedDetails.ogName;
  let address = parsed.address || resolvedDetails.ogAddress;
  if (name && looksLikeStreetAddress(name)) {
    if (!address) address = name;
    name = undefined;
  }
  let priceRange = resolvedDetails.ogPriceRange;
  let description: string | undefined;
  let googleTypes: string[] | undefined;
  let googlePlaceId: string | undefined;
  let googleMapsUri: string | undefined;
  let source: "google_places" | "openstreetmap" | "url" = "url";
  let quotaExceeded = false;

  if (name || address) {
    const query = [name, address].filter(Boolean).join(", ");
    const lookup = await resolvePlacesLookup({
      groupId,
      textQuery: query,
      latitudeHint: latitude,
      longitudeHint: longitude,
    });
    if (lookup.source === "quota_exceeded") {
      quotaExceeded = true;
    }
    const gp = lookup.data;
    if (gp) {
      source = "google_places";
      if (gp.googlePlaceId) googlePlaceId = gp.googlePlaceId;
      if (gp.googleMapsUri) googleMapsUri = gp.googleMapsUri;
      const isAddressOnlyType =
        gp.primaryType === "route" ||
        gp.primaryType === "street_address" ||
        gp.primaryType === "premise";
      if (gp.name && !isAddressOnlyType && !looksLikeStreetAddress(gp.name)) {
        name = gp.name;
      }
      if (gp.address) address = gp.address;
      if (gp.latitude != null) latitude = gp.latitude;
      if (gp.longitude != null) longitude = gp.longitude;
      if (gp.priceRange) priceRange = gp.priceRange;
      if (gp.description) description = gp.description;
      googleTypes = [
        ...(gp.primaryType ? [gp.primaryType] : []),
        ...(gp.types || []),
      ];
    }
  }

  let locationDetails: GeocodingResult | null = null;
  if (latitude && longitude) {
    locationDetails = await reverseGeocodeNominatim(latitude, longitude);
  } else if (address || name) {
    const fallbackResults = await searchAddressNominatim(address || name || "");
    if (fallbackResults.length > 0) {
      locationDetails = fallbackResults[0];
    }
  }

  if (locationDetails) {
    if (source === "url") source = "openstreetmap";
    if (!description) {
      if (locationDetails.extratags?.description) {
        description = locationDetails.extratags.description;
      } else if (locationDetails.extratags?.cuisine) {
        const cleanCuisine = locationDetails.extratags.cuisine
          .split(";")
          .map((c) => c.replace(/_/g, " ").trim())
          .filter(Boolean)
          .join(", ");
        if (cleanCuisine) description = `Cocina: ${cleanCuisine}`;
      }
    }
  }

  const suggestedOccasions = suggestOccasionsFromMetadata({
    types: googleTypes,
    categoryHint: resolvedDetails.ogCategoryHint,
    cuisine: locationDetails?.extratags?.cuisine,
    amenity: locationDetails?.extratags?.amenity,
  });

  const safeLocationName =
    locationDetails?.name &&
    locationDetails.name.trim().toLowerCase() !== (locationDetails.road || "").trim().toLowerCase() &&
    locationDetails.name.trim().toLowerCase() !== (locationDetails.city || "").trim().toLowerCase() &&
    !looksLikeStreetAddress(locationDetails.name)
      ? locationDetails.name
      : undefined;

  const finalName = name || safeLocationName;
  const finalAddress =
    address ||
    (locationDetails?.road
      ? `${locationDetails.road}${locationDetails.postcode ? `, ${locationDetails.postcode}` : ""}`
      : undefined);
  const finalLat = latitude ?? locationDetails?.latitude;
  const finalLng = longitude ?? locationDetails?.longitude;

  const canonicalMapsUrl = buildCanonicalGoogleMapsUrl({
    resolvedUrl: resolvedDetails.resolvedUrl,
    originalUrl: parsed.originalUrl,
    googleMapsUri,
    googlePlaceId,
    name: finalName,
    address: finalAddress,
    city: locationDetails?.city,
    latitude: finalLat,
    longitude: finalLng,
  });

  return {
    ...parsed,
    name: finalName,
    quotaExceeded,
    address: finalAddress,
    priceRange,
    description,
    suggestedOccasions,
    source,
    categoryHint: resolvedDetails.ogCategoryHint,
    latitude: finalLat,
    longitude: finalLng,
    resolvedUrl:
      canonicalMapsUrl ||
      (isValidGoogleMapsUrl(resolvedDetails.resolvedUrl)
        ? resolvedDetails.resolvedUrl
        : parsed.originalUrl),
    canonicalMapsUrl,
    googlePlaceId,
    locationDetails,
  };
}

export async function searchAddressAction(
  query: string,
  options?: SearchAddressOptions
): Promise<GeocodingResult[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];
  return searchAddressWithFallback(query, options);
}

export async function reverseGeocodeAction(
  lat: number,
  lng: number
): Promise<GeocodingResult | null> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }
  return reverseGeocodeNominatim(lat, lng);
}

async function resolveTargetGroupIdFromSpace(
  rawSpace: string | null | undefined,
  userId: string
): Promise<{ groupId: string | null; error?: string }> {
  const clean = (rawSpace || "").trim();
  if (!clean) {
    const ws = await getActiveWorkspace();
    if (!ws || ws.mode === "personal") return { groupId: null };
    if (ws.mode === "group" && ws.groupId) return { groupId: ws.groupId };
    if (ws.myGroups.length > 0) return { groupId: ws.myGroups[0].id };
    return { groupId: null };
  }

  if (clean === "personal") return { groupId: null };

  const groupId = clean.startsWith("group:") ? clean.slice("group:".length) : clean;
  const membership = await getGroupMembership(userId, groupId);
  if (!membership.isMember) {
    return { groupId: null, error: "No perteneces al grupo seleccionado." };
  }
  return { groupId };
}

export async function createPlaceAction(formData: FormData): Promise<CreatePlaceResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para añadir un sitio." };
  }

  const name = (formData.get("name") as string)?.trim().slice(0, 160);
  const address = (formData.get("address") as string)?.trim().slice(0, 300) || null;
  const city = (formData.get("city") as string)?.trim().slice(0, 120) || null;
  const explicitCountry = (formData.get("country") as string)?.trim().slice(0, 80) || null;
  const country = explicitCountry || parseCityCountry(city, address).country || null;
  const urlCheck = validateSafeHttpUrl(formData.get("googleMapsUrl") as string);
  if (urlCheck.invalid) {
    return { error: "El enlace de Google Maps debe empezar por http:// o https://." };
  }
  const googleMapsUrl = urlCheck.url;
  const priceRange = (formData.get("priceRange") as string) || "???";
  const notes = (formData.get("notes") as string)?.trim().slice(0, 2000) || null;

  const latStr = formData.get("latitude") as string;
  const lngStr = formData.get("longitude") as string;
  const latitude = latStr ? parseFloat(latStr) : null;
  const longitude = lngStr ? parseFloat(lngStr) : null;

  const occasionsSelected = formData.getAll("occasions") as string[];

  if (!name || name.length < 2) {
    return { error: "El nombre del establecimiento es obligatorio." };
  }

  if (
    latitude === null ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude === null ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return {
      error:
        "Las coordenadas (latitud y longitud) son obligatorias y deben estar en rango válido.",
    };
  }

  // Determinar espacio destino (targetSpace tiene prioridad; compatibilidad si viene communityPublished=false)
  const rawTargetSpace = formData.get("targetSpace") as string | null;
  const legacyPrivate =
    !rawTargetSpace && formData.get("communityPublished") === "false" ? "personal" : rawTargetSpace;

  const target = await resolveTargetGroupIdFromSpace(legacyPrivate, currentUser.id);
  if (target.error) {
    return { error: target.error };
  }

  const targetGroupId = target.groupId;

  const requestedCreatedById = (formData.get("createdById") as string | null)?.trim();
  let finalCreatedById = currentUser.id;
  if (requestedCreatedById && requestedCreatedById !== currentUser.id) {
    if (currentUser.role !== "admin") {
      if (!targetGroupId) {
        return { error: "No tienes permiso para asignar otro autor." };
      }
      const membership = await getGroupMembership(currentUser.id, targetGroupId);
      if (!membership.isGroupAdmin) {
        return { error: "No tienes permiso para asignar otro autor en este grupo." };
      }
    }
    const [targetAuthor] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, requestedCreatedById))
      .limit(1);
    if (!targetAuthor) {
      return { error: "El usuario seleccionado como autor no existe." };
    }
    finalCreatedById = targetAuthor.id;
  }

  const scopeKey = buildScopeKey(targetGroupId, finalCreatedById);
  const confirmDuplicate = formData.get("confirmDuplicate") === "1";
  const groupIntoPlaceId = (formData.get("groupIntoPlaceId") as string)?.trim() || "";
  const mapsUrlKey = normalizeMapsUrlKey(googleMapsUrl);
  const googlePlaceId = (formData.get("googlePlaceId") as string)?.trim() || null;

  if (groupIntoPlaceId) {
    const [targetPlace] = await db
      .select()
      .from(places)
      .where(and(eq(places.id, groupIntoPlaceId), isNull(places.deletedAt)))
      .limit(1);

    if (
      !targetPlace ||
      targetPlace.groupId !== targetGroupId ||
      (!targetGroupId && targetPlace.createdById !== finalCreatedById)
    ) {
      return { error: "El establecimiento destino seleccionado no es válido en este espacio." };
    }

    const targetPerms = await getPlacePermissions(currentUser, targetPlace);
    if (!targetPerms.canEdit) {
      return { error: "No tienes permisos para modificar el establecimiento destino." };
    }

    const existingExtraLocs = await db
      .select()
      .from(placeLocations)
      .where(eq(placeLocations.placeId, targetPlace.id));

    const alreadyHasLoc = isLocationAlreadyPresent([targetPlace, ...existingExtraLocs], {
      address,
      city,
      latitude,
      longitude,
      googleMapsUrl,
      mapsUrlKey,
      googlePlaceId,
    });

    if (!alreadyHasLoc) {
      await db.insert(placeLocations).values({
        placeId: targetPlace.id,
        label: city || null,
        address,
        city,
        country,
        latitude,
        longitude,
        googleMapsUrl,
        mapsUrlKey,
        googlePlaceId,
      });
    }

    if (occasionsSelected.length > 0) {
      const existingOccs = await db
        .select({ occasion: placeOccasions.occasion })
        .from(placeOccasions)
        .where(eq(placeOccasions.placeId, targetPlace.id));
      const existingOccSet = new Set(existingOccs.map((o) => o.occasion));
      const missingOccs = occasionsSelected
        .map((occId) => occId.trim().toLowerCase())
        .filter((occId) => occId && !existingOccSet.has(occId));

      if (missingOccs.length > 0) {
        await db
          .insert(occasionsTable)
          .values(
            missingOccs.map((cleanOcc) => {
              const known = KNOWN_OCCASIONS[cleanOcc];
              return {
                scopeKey,
                id: cleanOcc,
                name: known
                  ? known.name
                  : cleanOcc.charAt(0).toUpperCase() + cleanOcc.slice(1).replace(/[-_]/g, " "),
                icon: known ? known.icon : "🍽️",
              };
            })
          )
          .onConflictDoNothing();

        await db.insert(placeOccasions).values(
          Array.from(new Set(missingOccs)).map((occ) => ({
            placeId: targetPlace.id,
            occasion: occ,
          }))
        );
      }
    }

    const formTagsForGroup = (formData.getAll("tags") as string[])
      .flatMap((t) => t.split(","))
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0);
    if (formTagsForGroup.length > 0) {
      const existingTagRows = await db
        .select({ tag: placeTags.tag })
        .from(placeTags)
        .where(eq(placeTags.placeId, targetPlace.id));
      const existingTagSet = new Set(existingTagRows.map((r) => r.tag));
      const missingTags = Array.from(new Set(formTagsForGroup)).filter(
        (t) => !existingTagSet.has(t)
      );
      if (missingTags.length > 0) {
        await db
          .insert(tags)
          .values(missingTags.map((t) => ({ scopeKey, id: t, name: t })))
          .onConflictDoNothing();
        await db.insert(placeTags).values(
          missingTags.map((t) => ({
            placeId: targetPlace.id,
            tag: t,
          }))
        );
      }
    }

    const nextNotes =
      notes && (!targetPlace.notes || !targetPlace.notes.includes(notes))
        ? targetPlace.notes
          ? `${targetPlace.notes}\n---\n${notes}`
          : notes
        : targetPlace.notes;
    const nextPriceRange =
      targetPlace.priceRange === "???" && priceRange !== "???"
        ? priceRange
        : targetPlace.priceRange;

    if (nextNotes !== targetPlace.notes || nextPriceRange !== targetPlace.priceRange) {
      await db
        .update(places)
        .set({
          notes: nextNotes,
          priceRange: nextPriceRange,
          updatedAt: new Date(),
        })
        .where(eq(places.id, targetPlace.id));
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_SPACE_COOKIE, targetGroupId ? `group:${targetGroupId}` : "personal", {
      path: "/",
      maxAge: 31536000,
      sameSite: "lax",
    });

    await logAudit({
      actorUserId: currentUser.id,
      entityType: "place",
      entityId: targetPlace.id,
      action: "place_location_added",
      metadata: { name: targetPlace.name, city, address, groupId: targetGroupId },
    });

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/group-admin");
    redirect(`/?focus=${encodeURIComponent(targetPlace.id)}`);
  }

  if (!confirmDuplicate) {
    const topMatches = await findSpaceCandidateMatches({
      targetGroupId,
      ownerUserIdForPersonal: finalCreatedById,
      name,
      city,
      address,
      latitude,
      longitude,
      googleMapsUrl,
      mapsUrlKey,
      googlePlaceId,
    });

    if (topMatches.length > 0) {
      return {
        error: "Ya existe un establecimiento similar o con el mismo nombre en este espacio.",
        duplicateBlocked: true,
        duplicates: topMatches.map((m) => ({
          id: m.id,
          name: m.name,
          city: m.city,
          address: m.address,
          priceRange: m.priceRange,
          reason: m.reasonCode,
          locationsCount: m.locationsCount,
          distanceMeters: m.distanceMeters,
        })),
      };
    }
  }

  const [newPlace] = await db
    .insert(places)
    .values({
      groupId: targetGroupId,
      name,
      address,
      city,
      country,
      latitude,
      longitude,
      googleMapsUrl,
      mapsUrlKey,
      googlePlaceId,
      priceRange,
      notes,
      communityPublished: targetGroupId !== null,
      createdById: finalCreatedById,
    })
    .returning();

  if (occasionsSelected.length > 0) {
    await db
      .insert(occasionsTable)
      .values(
        occasionsSelected.map((occId) => {
          const cleanOcc = occId.trim().toLowerCase();
          const known = KNOWN_OCCASIONS[cleanOcc];
          return {
            scopeKey,
            id: cleanOcc,
            name: known
              ? known.name
              : cleanOcc.charAt(0).toUpperCase() + cleanOcc.slice(1).replace(/[-_]/g, " "),
            icon: known ? known.icon : "🍽️",
          };
        })
      )
      .onConflictDoNothing();

    await db.insert(placeOccasions).values(
      occasionsSelected.map((occ) => ({
        placeId: newPlace.id,
        occasion: occ,
      }))
    );
  }

  const formTags = (formData.getAll("tags") as string[])
    .flatMap((t) => t.split(","))
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0);

  const uniqueTags = Array.from(new Set(formTags));
  if (uniqueTags.length > 0) {
    await db
      .insert(tags)
      .values(uniqueTags.map((t) => ({ scopeKey, id: t, name: t })))
      .onConflictDoNothing();

    await db.insert(placeTags).values(
      uniqueTags.map((t) => ({
        placeId: newPlace.id,
        tag: t,
      }))
    );
  }

  // Sincronizar cookie del espacio activo para que al volver a '/' muestre el espacio donde se guardó
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_SPACE_COOKIE, targetGroupId ? `group:${targetGroupId}` : "personal", {
    path: "/",
    maxAge: 31536000,
    sameSite: "lax",
  });

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: newPlace.id,
    action: "place_created",
    metadata: { name, city, groupId: targetGroupId },
  });

  // Si venía de un apunte rápido ("Por completar"), eliminarlo al guardar el sitio completo
  const draftId = String(formData.get("draftId") || "").trim();
  if (draftId) {
    try {
      await db
        .delete(quickPlaceNotes)
        .where(
          targetGroupId
            ? and(eq(quickPlaceNotes.id, draftId), eq(quickPlaceNotes.groupId, targetGroupId))
            : and(eq(quickPlaceNotes.id, draftId), eq(quickPlaceNotes.userId, currentUser.id))
        );
    } catch {
      // No bloquear la creación del sitio si el apunte ya no existe
    }
  }

  revalidatePath("/");
  redirect(`/?focus=${encodeURIComponent(newPlace.id)}`);
}

export async function updatePlaceAction(
  placeId: string,
  formData: FormData
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para editar un sitio." };
  }

  const [existing] = await db
    .select()
    .from(places)
    .where(and(eq(places.id, placeId), isNull(places.deletedAt)))
    .limit(1);

  if (!existing) {
    return { error: "Establecimiento no encontrado." };
  }

  const perms = await getPlacePermissions(currentUser, existing);
  if (!perms.canEdit) {
    return { error: "No tienes permiso para editar este establecimiento." };
  }

  const name = (formData.get("name") as string)?.trim().slice(0, 160);
  if (!name || name.length < 2) {
    return { error: "El nombre del establecimiento es obligatorio." };
  }

  const address = (formData.get("address") as string)?.trim().slice(0, 300) || null;
  const city = (formData.get("city") as string)?.trim().slice(0, 120) || null;
  const explicitCountry = (formData.get("country") as string)?.trim().slice(0, 80) || null;
  const country = explicitCountry || parseCityCountry(city, address).country || null;
  const urlCheck = validateSafeHttpUrl(formData.get("googleMapsUrl") as string);
  if (urlCheck.invalid) {
    return { error: "El enlace de Google Maps debe empezar por http:// o https://." };
  }
  const googleMapsUrl = urlCheck.url;
  const priceRange = (formData.get("priceRange") as string) || "???";
  const notes = (formData.get("notes") as string)?.trim().slice(0, 2000) || null;

  const latStr = (formData.get("latitude") as string)?.trim();
  const lngStr = (formData.get("longitude") as string)?.trim();
  const parsedLat = latStr ? parseFloat(latStr) : null;
  const parsedLng = lngStr ? parseFloat(lngStr) : null;
  const latitude = parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null;
  const longitude = parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null;

  if (
    latitude === null ||
    latitude < -90 ||
    latitude > 90 ||
    longitude === null ||
    longitude < -180 ||
    longitude > 180
  ) {
    return {
      error:
        "Las coordenadas (latitud y longitud) son obligatorias y deben estar en rango válido.",
    };
  }

  const occasionsSelected = Array.from(
    new Set(
      (formData.getAll("occasions") as string[])
        .map((o) => o.trim().toLowerCase())
        .filter((o) => o.length > 0 && o.length <= 60)
    )
  );
  const formTags = (formData.getAll("tags") as string[])
    .flatMap((t) => t.split(","))
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0);
  const uniqueTags = Array.from(new Set(formTags));

  const scopeKey = buildScopeKey(existing.groupId, existing.createdById);

  const requestedCreatedById = (formData.get("createdById") as string | null)?.trim();
  let nextCreatedById = existing.createdById;
  if (requestedCreatedById && requestedCreatedById !== existing.createdById) {
    if (currentUser.role !== "admin" && !perms.isGroupAdmin) {
      return { error: "No tienes permiso para reasignar el autor de este establecimiento." };
    }
    const [targetAuthor] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, requestedCreatedById))
      .limit(1);
    if (!targetAuthor) {
      return { error: "El usuario seleccionado como autor no existe." };
    }
    if (existing.groupId && currentUser.role !== "admin") {
      const targetMembership = await getGroupMembership(targetAuthor.id, existing.groupId);
      if (!targetMembership.isMember) {
        return { error: "El autor seleccionado no pertenece a este grupo." };
      }
    }
    nextCreatedById = targetAuthor.id;
  }

  await db.transaction(async (tx) => {
    await tx
      .update(places)
      .set({
        name,
        address,
        city,
        country,
        latitude,
        longitude,
        googleMapsUrl,
        mapsUrlKey: normalizeMapsUrlKey(googleMapsUrl),
        ...(formData.has("isClosed")
          ? { isClosed: formData.get("isClosed") === "true" }
          : {}),
        priceRange,
        notes,
        createdById: nextCreatedById,
        updatedAt: new Date(),
      })
      .where(eq(places.id, placeId));

    await tx.delete(placeOccasions).where(eq(placeOccasions.placeId, placeId));
    if (occasionsSelected.length > 0) {
      await tx
        .insert(occasionsTable)
        .values(
          occasionsSelected.map((occ) => ({
            scopeKey,
            id: occ,
            name: occ,
            icon: "🍽️",
          }))
        )
        .onConflictDoNothing();
      await tx.insert(placeOccasions).values(
        occasionsSelected.map((occ) => ({
          placeId,
          occasion: occ,
        }))
      );
    }

    await tx.delete(placeTags).where(eq(placeTags.placeId, placeId));
    if (uniqueTags.length > 0) {
      await tx
        .insert(tags)
        .values(
          uniqueTags.map((t) => ({
            scopeKey,
            id: t,
            name: t,
          }))
        )
        .onConflictDoNothing();

      await tx.insert(placeTags).values(
        uniqueTags.map((t) => ({
          placeId,
          tag: t,
        }))
      );
    }
  });

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: placeId,
    action: "place_updated",
    metadata: { name, groupId: existing.groupId },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  return { success: true };
}

/**
 * Copia un establecimiento de forma independiente (aislamiento total v2)
 * a otro grupo del usuario o a su «Mapa Personal» privado.
 */
export async function copyPlaceToSpaceAction(
  sourcePlaceId: string,
  targetSpace: string
): Promise<{ success?: boolean; placeId?: string; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión." };
  }

  const [source] = await db
    .select()
    .from(places)
    .where(and(eq(places.id, sourcePlaceId), isNull(places.deletedAt)))
    .limit(1);

  if (!source) {
    return { error: "Establecimiento de origen no encontrado." };
  }

  const sourcePerms = await getPlacePermissions(currentUser, source);
  if (!sourcePerms.canRead) {
    return { error: "No tienes acceso al establecimiento de origen." };
  }

  const target = await resolveTargetGroupIdFromSpace(targetSpace, currentUser.id);
  if (target.error) {
    return { error: target.error };
  }

  const targetGroupId = target.groupId;
  if (source.groupId === targetGroupId) {
    return { error: "Este sitio ya pertenece a ese espacio." };
  }

  const targetScopeKey = buildScopeKey(targetGroupId, currentUser.id);

  const [srcOccs, srcTags, [myInteraction]] = await Promise.all([
    db.select().from(placeOccasions).where(eq(placeOccasions.placeId, source.id)),
    db.select().from(placeTags).where(eq(placeTags.placeId, source.id)),
    db
      .select()
      .from(userPlaces)
      .where(and(eq(userPlaces.placeId, source.id), eq(userPlaces.userId, currentUser.id)))
      .limit(1),
  ]);

  const [copied] = await db
    .insert(places)
    .values({
      groupId: targetGroupId,
      name: source.name,
      address: source.address,
      city: source.city,
      country: source.country,
      latitude: source.latitude,
      longitude: source.longitude,
      googleMapsUrl: source.googleMapsUrl,
      priceRange: source.priceRange,
      notes: source.notes,
      communityPublished: targetGroupId !== null,
      mapsUrlKey: source.mapsUrlKey,
      isClosed: source.isClosed,
      createdById: currentUser.id,
    })
    .returning();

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

    await db.insert(placeOccasions).values(
      srcOccs.map((o) => ({
        placeId: copied.id,
        occasion: o.occasion,
      }))
    );
  }

  if (srcTags.length > 0) {
    await db
      .insert(tags)
      .values(srcTags.map((t) => ({ scopeKey: targetScopeKey, id: t.tag, name: t.tag })))
      .onConflictDoNothing();

    await db.insert(placeTags).values(
      srcTags.map((t) => ({
        placeId: copied.id,
        tag: t.tag,
      }))
    );
  }

  // Conservar la valoración / estado personal del propio usuario sobre su nueva copia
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

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: copied.id,
    action: "place_copied",
    metadata: {
      sourcePlaceId: source.id,
      name: source.name,
      targetGroupId,
    },
  });

  revalidatePath("/");
  return { success: true, placeId: copied.id };
}

export async function deletePlaceAction(placeId: string) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "No autorizado." };
  }

  const [place] = await db
    .select()
    .from(places)
    .where(and(eq(places.id, placeId), isNull(places.deletedAt)))
    .limit(1);

  if (!place) {
    return { error: "Establecimiento no encontrado." };
  }

  const perms = await getPlacePermissions(currentUser, place);
  if (!perms.canDelete) {
    return {
      error: "Solo el autor del sitio o un administrador del grupo puede eliminarlo.",
    };
  }

  await db
    .update(places)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(places.id, placeId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: placeId,
    action: "place_deleted",
    metadata: { name: place.name, groupId: place.groupId, softDelete: true },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
}

/**
 * Envía múltiples establecimientos a la papelera (borrado lógico reversible 30 días).
 */
export async function bulkDeletePlacesAction(placeIds: string[]) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "No autorizado." };
  }

  if (!placeIds || placeIds.length === 0) {
    return { error: "No se seleccionó ningún establecimiento para eliminar." };
  }
  const safeIds = Array.from(new Set(placeIds)).slice(0, 200);

  const targetPlaces = await db
    .select({ id: places.id, groupId: places.groupId, createdById: places.createdById })
    .from(places)
    .where(and(inArray(places.id, safeIds), isNull(places.deletedAt)));

  if (targetPlaces.length === 0) {
    return { error: "No se encontraron los establecimientos seleccionados." };
  }

  if (currentUser.role !== "admin") {
    const groupIds = Array.from(
      new Set(targetPlaces.map((p) => p.groupId).filter((g): g is string => Boolean(g)))
    );
    const adminGroupSet = new Set<string>();
    if (groupIds.length > 0) {
      const memberships = await db
        .select({ groupId: sharingGroupMembers.groupId, role: sharingGroupMembers.role })
        .from(sharingGroupMembers)
        .where(
          and(
            eq(sharingGroupMembers.userId, currentUser.id),
            inArray(sharingGroupMembers.groupId, groupIds)
          )
        );
      for (const m of memberships) {
        if (m.role === "creator" || m.role === "admin") adminGroupSet.add(m.groupId);
      }
    }
    for (const p of targetPlaces) {
      const allowed =
        p.groupId === null
          ? p.createdById === currentUser.id
          : adminGroupSet.has(p.groupId);
      if (!allowed) {
        return {
          error: "Solo los administradores del espacio pueden eliminar establecimientos en bloque.",
        };
      }
    }
  }

  const validIds = targetPlaces.map((p) => p.id);

  await db
    .update(places)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(inArray(places.id, validIds));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: "bulk",
    action: "place_bulk_deleted",
    metadata: { count: validIds.length, softDelete: true },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true, count: validIds.length };
}

/**
 * Devuelve los espacios destino a los que el usuario puede copiar sitios desde administración:
 * - Superadmin: todos los grupos + su Mapa Personal.
 * - Admin de grupo: los grupos donde es creador/admin + su Mapa Personal.
 */
export async function getCopyTargetSpacesAction(): Promise<CopyTargetSpaceOption[]> {
  return getCopyTargetSpacesImpl();
}

/**
 * Previsualiza qué sitios entrarían en conflicto (duplicados) al copiarlos a un espacio destino.
 */
export async function previewCopyPlacesAction(
  placeIds: string[],
  targetSpace: string
): Promise<{
  conflicts?: CopyConflictPreview[];
  validIds?: string[];
  error?: string;
}> {
  return previewCopyPlacesImpl(placeIds, targetSpace);
}

/**
 * Copia uno o varios sitios a otro grupo o Mapa Personal con resolución de conflictos
 * ('skip' | 'replace' | 'keep_both') y soporte de Deshacer durante 10 minutos.
 */
export async function bulkCopyPlacesAction(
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
  return bulkCopyPlacesImpl(items, targetSpace, options);
}

/**
 * Deshace una copia masiva realizada en los últimos 10 minutos.
 */
export async function undoBulkCopyAction(
  batchId: string
): Promise<{ success?: boolean; error?: string }> {
  return undoBulkCopyImpl(batchId);
}

/**
 * Lista los sitios en papelera (purgando automáticamente los que superen 30 días).
 */
export async function getTrashPlacesAction(groupId?: string | null): Promise<TrashPlaceItem[]> {
  return getTrashPlacesImpl(groupId);
}

export async function restorePlaceAction(placeId: string): Promise<{ success?: boolean; error?: string }> {
  return restorePlaceImpl(placeId);
}

export async function purgePlaceAction(placeId: string): Promise<{ success?: boolean; error?: string }> {
  return purgePlaceImpl(placeId);
}

export async function getAllPlaces(
  userCoords?: UserCoordinates,
  options?: { forceAllForSuperAdmin?: boolean; explicitGroupId?: string | null }
): Promise<PlaceWithDetails[]> {
  return getAllPlacesImpl(userCoords, options);
}

/**
 * Busca posibles establecimientos duplicados ÚNICAMENTE dentro del espacio destino
 * (aislamiento total v2: nunca filtra ni bloquea entre grupos distintos).
 */
export async function findPotentialDuplicatesAction(params: {
  name?: string;
  address?: string | null;
  city?: string | null;
  googleMapsUrl?: string | null;
  googlePlaceId?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  targetSpace?: string | null;
}): Promise<PotentialDuplicate[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  const target = await resolveTargetGroupIdFromSpace(params.targetSpace, currentUser.id);
  if (target.error) return [];

  const matches = await findSpaceCandidateMatches({
    targetGroupId: target.groupId,
    ownerUserIdForPersonal: currentUser.id,
    name: params.name,
    address: params.address,
    city: params.city,
    googleMapsUrl: params.googleMapsUrl,
    googlePlaceId: params.googlePlaceId,
    latitude: params.latitude,
    longitude: params.longitude,
  });

  return matches.map((m) => ({
    id: m.id,
    name: m.name,
    city: m.city,
    address: m.address,
    priceRange: m.priceRange,
    distanceMeters: m.distanceMeters,
    locationsCount: m.locationsCount,
    reasonCode: m.reasonCode,
    reason: m.reason,
  }));
}

/**
 * Fusiona o agrupa dos establecimientos duplicados dentro del mismo espacio en uno principal:
 * transfiere comentarios, estados personales, valoraciones, notas privadas, ocasiones, etiquetas y listas.
 * Con `keepAddressAsBranch: true`, conserva la dirección del segundo sitio como sede adicional.
 */
export async function mergePlacesAction(
  primaryPlaceId: string,
  duplicatePlaceId: string,
  options?: { keepAddressAsBranch?: boolean }
): Promise<{ success?: boolean; error?: string }> {
  return mergePlacesImpl(primaryPlaceId, duplicatePlaceId, options);
}

/**
 * Agrupa o fusiona múltiples establecimientos dentro de una sola ficha principal en una
 * única operación, conservando sus direcciones como sucursales cuando `keepAddressAsBranch` es true.
 */
export async function mergeMultiplePlacesAction(
  primaryPlaceId: string,
  sourcePlaceIds: string[],
  options?: { keepAddressAsBranch?: boolean; finalName?: string }
): Promise<{ success?: boolean; mergedCount?: number; error?: string }> {
  return mergeMultiplePlacesImpl(primaryPlaceId, sourcePlaceIds, options);
}

/**
 * Añade una nueva dirección / sede adicional a un establecimiento existente.
 */
export async function addPlaceLocationAction(
  placeId: string,
  payload: {
    label?: string | null;
    address?: string | null;
    city?: string | null;
    country?: string | null;
    latitude: number | null;
    longitude: number | null;
    googleMapsUrl?: string | null;
    googlePlaceId?: string | null;
  }
): Promise<{ success?: boolean; location?: PlaceLocation; error?: string }> {
  return addPlaceLocationImpl(placeId, payload);
}

/**
 * Elimina una dirección / sede adicional de un establecimiento.
 */
export async function deletePlaceLocationAction(
  placeId: string,
  locationId: string
): Promise<{ success?: boolean; error?: string }> {
  return deletePlaceLocationImpl(placeId, locationId);
}

/**
 * Intercambia una sede secundaria con la sede principal de un establecimiento.
 */
export async function promotePlaceLocationAction(
  placeId: string,
  locationId: string
): Promise<{ success?: boolean; error?: string }> {
  return promotePlaceLocationImpl(placeId, locationId);
}

export interface CrossSpaceMatch {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  googleMapsUrl: string | null;
  spaceId: string;
  spaceName: string;
  spaceIcon: string;
  reason: DuplicateMatchReason;
}

/**
 * Punto 4A: Detecta si un local ya existe en alguno de los espacios que el usuario puede leer
 * (su Mapa Personal y sus grupos) para ofrecer importar sus datos básicos sin duplicar esfuerzo.
 */
export async function checkPlaceAcrossSpacesAction(params: {
  name?: string;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string | null;
  targetSpace?: string | null;
}): Promise<{ inOtherSpaces: CrossSpaceMatch[] }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { inOtherSpaces: [] };

  const cleanName = (params.name || "").trim();
  const cleanUrlKey = normalizeMapsUrlKey(params.googleMapsUrl);
  const hasCoords =
    typeof params.latitude === "number" &&
    typeof params.longitude === "number" &&
    !isNaN(params.latitude) &&
    !isNaN(params.longitude);

  if (cleanName.length < 3 && !cleanUrlKey && !hasCoords) {
    return { inOtherSpaces: [] };
  }

  const memberships = await db
    .select({
      groupId: sharingGroupMembers.groupId,
      groupName: sharingGroups.name,
      groupIcon: sharingGroups.icon,
    })
    .from(sharingGroupMembers)
    .innerJoin(sharingGroups, eq(sharingGroupMembers.groupId, sharingGroups.id))
    .where(eq(sharingGroupMembers.userId, currentUser.id));

  const groupIds = memberships.map((m) => m.groupId);
  const groupInfoMap = new Map(memberships.map((m) => [m.groupId, m]));

  const rows = await db
    .select({
      id: places.id,
      groupId: places.groupId,
      name: places.name,
      address: places.address,
      city: places.city,
      country: places.country,
      latitude: places.latitude,
      longitude: places.longitude,
      googleMapsUrl: places.googleMapsUrl,
      mapsUrlKey: places.mapsUrlKey,
      googlePlaceId: places.googlePlaceId,
    })
    .from(places)
    .where(
      and(
        isNull(places.deletedAt),
        groupIds.length > 0
          ? or(
              and(isNull(places.groupId), eq(places.createdById, currentUser.id)),
              inArray(places.groupId, groupIds)
            )
          : and(isNull(places.groupId), eq(places.createdById, currentUser.id))
      )
    );

  const targetGroupId =
    !params.targetSpace || params.targetSpace === "personal" ? null : params.targetSpace;

  const inOtherSpaces: CrossSpaceMatch[] = [];
  for (const row of rows) {
    if (row.groupId === targetGroupId) continue;
    const reason = matchPlaceIdentity(
      {
        name: cleanName,
        latitude: hasCoords ? params.latitude! : null,
        longitude: hasCoords ? params.longitude! : null,
        googleMapsUrl: params.googleMapsUrl,
        mapsUrlKey: cleanUrlKey,
      },
      row
    );
    if (reason) {
      const grp = row.groupId ? groupInfoMap.get(row.groupId) : null;
      inOtherSpaces.push({
        id: row.id,
        name: row.name,
        address: row.address,
        city: row.city,
        country: row.country,
        latitude: row.latitude,
        longitude: row.longitude,
        googleMapsUrl: row.googleMapsUrl,
        spaceId: row.groupId || "personal",
        spaceName: grp?.groupName || "Mi Mapa Personal",
        spaceIcon: grp?.groupIcon || "🏠",
        reason,
      });
      if (inOtherSpaces.length >= 3) break;
    }
  }

  return { inOtherSpaces };
}

/**
 * Genera el enlace público firmado (/p/[id]?s=<token>) para compartir la ficha
 * de un restaurante con tarjeta Open Graph sin exponer notas privadas ni comentarios.
 */
export async function getPlaceShareLinkAction(
  placeId: string
): Promise<{ path?: string; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión." };
  }

  const [place] = await db
    .select({
      id: places.id,
      groupId: places.groupId,
      createdById: places.createdById,
    })
    .from(places)
    .where(and(eq(places.id, placeId), isNull(places.deletedAt)))
    .limit(1);

  if (!place) {
    return { error: "Establecimiento no encontrado." };
  }

  const isGlobalAdmin = currentUser.role === "admin";
  if (!isGlobalAdmin) {
    if (place.groupId === null) {
      if (place.createdById !== currentUser.id) {
        return { error: "No tienes acceso a este establecimiento." };
      }
    } else {
      const membership = await getGroupMembership(currentUser.id, place.groupId);
      if (!membership.isMember) {
        return { error: "No tienes acceso a este establecimiento." };
      }
    }
  }

  const token = signPlaceShareToken(place.id);
  return { path: `/p/${place.id}?s=${token}` };
}

/**
 * Marca o desmarca un establecimiento como cerrado permanentemente.
 */
export async function togglePlaceClosedAction(
  placeId: string,
  isClosed: boolean
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para modificar el estado." };
  }

  const [existing] = await db
    .select()
    .from(places)
    .where(and(eq(places.id, placeId), isNull(places.deletedAt)))
    .limit(1);

  if (!existing) {
    return { error: "Establecimiento no encontrado." };
  }

  const perms = await getPlacePermissions(currentUser, existing);
  if (!perms.canEdit) {
    return { error: "No tienes permisos para editar este establecimiento." };
  }

  await db
    .update(places)
    .set({
      isClosed,
      updatedAt: new Date(),
    })
    .where(eq(places.id, placeId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: placeId,
    action: isClosed ? "place_closed" : "place_reopened",
    metadata: { name: existing.name, isClosed },
  });

  revalidatePath("/");
  return { success: true };
}

/**
 * Obtiene los pares de coincidencias omitidas en Salud de datos cuyos dos locales
 * pertenecen al conjunto de sitios consultado.
 */
export async function getDismissedPlaceMatchesForPlaces(
  placeIds: string[]
): Promise<DismissedPlaceMatch[]> {
  return getDismissedPlaceMatchesForPlacesImpl(placeIds);
}

/**
 * Omite de forma persistente uno o varios pares de coincidencias (mismo nombre o duplicado)
 * para que dejen de aparecer en Salud de datos para los administradores del espacio.
 */
export async function dismissPlaceHealthMatchesAction(
  pairs: Array<{ placeAId: string; placeBId: string; kind: PlaceMatchDismissalKind }>
): Promise<{ success?: boolean; dismissed?: DismissedPlaceMatch[]; error?: string }> {
  return dismissPlaceHealthMatchesImpl(pairs);
}

/**
 * Restaura un par previamente omitido en Salud de datos para que vuelva a evaluarse.
 */
export async function restorePlaceHealthMatchAction(
  placeAId: string,
  placeBId: string,
  kind: PlaceMatchDismissalKind
): Promise<{ success?: boolean; error?: string }> {
  return restorePlaceHealthMatchImpl(placeAId, placeBId, kind);
}
