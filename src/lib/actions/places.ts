"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq, asc, desc, and, or, isNull, isNotNull, sql, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import { sendPushNotificationToGroup } from "@/lib/push";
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
import { getSetting } from "@/lib/actions/settings";
import {
  searchAddressNominatim,
  reverseGeocodeNominatim,
  type GeocodingResult,
} from "@/lib/geocoding";
import { parseCityCountry } from "@/lib/location";
import { signPlaceShareToken } from "@/lib/share-token";

export interface PlaceWithDetails extends Place {
  createdByName: string;
  createdByUsername?: string | null;
  occasions: string[];
  tags: string[];
  distanceMeters?: number | null;
  isFavorite?: boolean;
  personalStatus?: "pending" | "visited" | null;
  rating?: number | null;
  privateNotes?: string | null;
  commentsCount?: number;
  commentsTexts?: string[];
  commentAuthors?: string[];
  dishes?: Array<{ id: string; name: string; normalizedName: string; votesCount: number }>;
  experienceStatus?: "visited_by_me" | "visited_by_others" | "untried";
  groupName?: string | null;
  groupIcon?: string | null;
  canEdit?: boolean;
  canDelete?: boolean;
  pendingUserIds?: string[];
  visitedUserIds?: string[];
  favoriteUserIds?: string[];
  highRatedUserIds?: string[];
  groupRatingAvg?: number | null;
  groupRatingsCount?: number;
  extraLocations?: PlaceLocation[];
}

export interface CommunityUserSummary {
  id: string;
  name: string;
  username: string | null;
}

/**
 * Devuelve únicamente los integrantes activos del espacio actual (aislamiento v2):
 * - Modo grupo: solo miembros activos de ese grupo.
 * - Modo personal: lista vacía (mapa individual).
 * - Modo todos: miembros de los grupos a los que pertenece el usuario.
 */
export async function getCommunityUsers(
  explicitGroupId?: string | null
): Promise<CommunityUserSummary[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  let targetGroupIds: string[] = [];

  if (explicitGroupId !== undefined) {
    if (!explicitGroupId) return [];
    const membership = await getGroupMembership(currentUser.id, explicitGroupId);
    if (!membership.isMember && currentUser.role !== "admin") return [];
    targetGroupIds = [explicitGroupId];
  } else {
    const workspace = await getActiveWorkspace();
    if (!workspace || workspace.mode === "personal") return [];
    if (workspace.mode === "group" && workspace.groupId) {
      targetGroupIds = [workspace.groupId];
    } else if (workspace.mode === "all") {
      targetGroupIds = workspace.myGroups.map((g) => g.id);
    }
  }

  if (targetGroupIds.length === 0) return [];

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
    })
    .from(sharingGroupMembers)
    .innerJoin(users, eq(sharingGroupMembers.userId, users.id))
    .where(
      and(inArray(sharingGroupMembers.groupId, targetGroupIds), eq(users.status, "active"))
    );

  const unique = new Map<string, CommunityUserSummary>();
  for (const r of rows) {
    unique.set(r.id, r);
  }

  return Array.from(unique.values()).sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export interface UserCoordinates {
  latitude: number;
  longitude: number;
  radiusKm?: number;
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

export async function parseUrlAction(rawUrl: string, targetSpace?: string | null) {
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

  const groupId =
    targetSpace && targetSpace !== "personal"
      ? targetSpace.replace(/^group:/, "")
      : null;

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

export async function searchAddressAction(query: string): Promise<GeocodingResult[]> {
  return searchAddressNominatim(query);
}

export async function reverseGeocodeAction(
  lat: number,
  lng: number
): Promise<GeocodingResult | null> {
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

  const name = (formData.get("name") as string)?.trim();
  const address = (formData.get("address") as string)?.trim() || null;
  const city = (formData.get("city") as string)?.trim() || null;
  const explicitCountry = (formData.get("country") as string)?.trim() || null;
  const country = explicitCountry || parseCityCountry(city, address).country || null;
  const googleMapsUrl = (formData.get("googleMapsUrl") as string)?.trim() || null;
  const priceRange = (formData.get("priceRange") as string) || "???";
  const notes = (formData.get("notes") as string)?.trim() || null;

  const latStr = formData.get("latitude") as string;
  const lngStr = formData.get("longitude") as string;
  const latitude = latStr ? parseFloat(latStr) : null;
  const longitude = lngStr ? parseFloat(lngStr) : null;

  const occasionsSelected = formData.getAll("occasions") as string[];

  if (!name || name.length < 2) {
    return { error: "El nombre del establecimiento es obligatorio." };
  }

  if (latitude === null || isNaN(latitude) || longitude === null || isNaN(longitude)) {
    return {
      error:
        "Las coordenadas (latitud y longitud) son obligatorias para situar el establecimiento en el mapa.",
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

  if (targetGroupId) {
    const [groupInfo] = await db
      .select({ name: sharingGroups.name })
      .from(sharingGroups)
      .where(eq(sharingGroups.id, targetGroupId))
      .limit(1);

    void sendPushNotificationToGroup({
      groupId: targetGroupId,
      excludeUserId: currentUser.id,
      eventType: "new_place",
      title: groupInfo?.name ? `📍 ${groupInfo.name}` : "📍 Nuevo sitio en tu grupo",
      body: `${currentUser.name} añadió ${name}${city ? ` (${city})` : ""}`,
      url: `/?focus=${encodeURIComponent(newPlace.id)}`,
      tag: `place-${newPlace.id}`,
    });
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
    .where(eq(places.id, placeId))
    .limit(1);

  if (!existing) {
    return { error: "Establecimiento no encontrado." };
  }

  const perms = await getPlacePermissions(currentUser, existing);
  if (!perms.canEdit) {
    return { error: "No tienes permiso para editar este establecimiento." };
  }

  const name = (formData.get("name") as string)?.trim();
  if (!name || name.length < 2) {
    return { error: "El nombre del establecimiento es obligatorio." };
  }

  const address = (formData.get("address") as string)?.trim() || null;
  const city = (formData.get("city") as string)?.trim() || null;
  const explicitCountry = (formData.get("country") as string)?.trim() || null;
  const country = explicitCountry || parseCityCountry(city, address).country || null;
  const googleMapsUrl = (formData.get("googleMapsUrl") as string)?.trim() || null;
  const priceRange = (formData.get("priceRange") as string) || "???";
  const notes = (formData.get("notes") as string)?.trim() || null;

  const latStr = (formData.get("latitude") as string)?.trim();
  const lngStr = (formData.get("longitude") as string)?.trim();
  const parsedLat = latStr ? parseFloat(latStr) : null;
  const parsedLng = lngStr ? parseFloat(lngStr) : null;
  const latitude = parsedLat !== null && !isNaN(parsedLat) ? parsedLat : null;
  const longitude = parsedLng !== null && !isNaN(parsedLng) ? parsedLng : null;

  if (latitude === null || isNaN(latitude) || longitude === null || isNaN(longitude)) {
    return {
      error:
        "Las coordenadas (latitud y longitud) son obligatorias para situar el establecimiento en el mapa.",
    };
  }

  const occasionsSelected = formData.getAll("occasions") as string[];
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
    nextCreatedById = targetAuthor.id;
  }

  await db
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

  await db.delete(placeOccasions).where(eq(placeOccasions.placeId, placeId));
  if (occasionsSelected.length > 0) {
    await db.insert(placeOccasions).values(
      occasionsSelected.map((occ) => ({
        placeId,
        occasion: occ,
      }))
    );
  }

  await db.delete(placeTags).where(eq(placeTags.placeId, placeId));
  if (uniqueTags.length > 0) {
    await db
      .insert(tags)
      .values(
        uniqueTags.map((t) => ({
          scopeKey,
          id: t,
          name: t,
        }))
      )
      .onConflictDoNothing();

    await db.insert(placeTags).values(
      uniqueTags.map((t) => ({
        placeId,
        tag: t,
      }))
    );
  }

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
    .where(eq(places.id, sourcePlaceId))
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

  const targetPlaces = await db
    .select({ id: places.id, groupId: places.groupId, createdById: places.createdById })
    .from(places)
    .where(and(inArray(places.id, placeIds), isNull(places.deletedAt)));

  if (targetPlaces.length === 0) {
    return { error: "No se encontraron los establecimientos seleccionados." };
  }

  if (currentUser.role !== "admin") {
    for (const p of targetPlaces) {
      const perms = await getPlacePermissions(currentUser, p);
      if (!perms.isGroupAdmin) {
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

export interface CopyTargetSpaceOption {
  value: string;
  label: string;
  icon: string;
}

/**
 * Devuelve los espacios destino a los que el usuario puede copiar sitios desde administración:
 * - Superadmin: todos los grupos + su Mapa Personal.
 * - Admin de grupo: los grupos donde es creador/admin + su Mapa Personal.
 */
export async function getCopyTargetSpacesAction(): Promise<CopyTargetSpaceOption[]> {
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

export interface CopyConflictPreview {
  placeId: string;
  placeName: string;
  existingId: string;
  existingName: string;
  reason: DuplicateMatchReason;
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

    // Estrategia 'keep_both' o sin conflicto: crear nuevo registro independiente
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

/**
 * Deshace una copia masiva realizada en los últimos 10 minutos.
 */
export async function undoBulkCopyAction(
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

export interface TrashPlaceItem {
  id: string;
  name: string;
  city: string | null;
  groupId: string | null;
  groupName: string | null;
  groupIcon: string | null;
  deletedAt: Date;
}

/**
 * Lista los sitios en papelera (purgando automáticamente los que superen 30 días).
 */
export async function getTrashPlacesAction(groupId?: string | null): Promise<TrashPlaceItem[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  if (groupId) {
    const membership = await getGroupMembership(currentUser.id, groupId);
    if (!membership.isGroupAdmin && currentUser.role !== "admin") return [];
  } else if (currentUser.role !== "admin") {
    return [];
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  await db
    .delete(places)
    .where(and(isNotNull(places.deletedAt), lt(places.deletedAt, thirtyDaysAgo)));

  const rows = await db
    .select({
      id: places.id,
      name: places.name,
      city: places.city,
      groupId: places.groupId,
      groupName: sharingGroups.name,
      groupIcon: sharingGroups.icon,
      deletedAt: places.deletedAt,
    })
    .from(places)
    .leftJoin(sharingGroups, eq(places.groupId, sharingGroups.id))
    .where(
      groupId
        ? and(isNotNull(places.deletedAt), eq(places.groupId, groupId))
        : and(
            isNotNull(places.deletedAt),
            or(isNotNull(places.groupId), eq(places.createdById, currentUser.id))
          )
    )
    .orderBy(desc(places.deletedAt));

  return rows.map((r) => ({
    ...r,
    deletedAt: r.deletedAt!,
  }));
}

export async function restorePlaceAction(placeId: string): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [place] = await db
    .select()
    .from(places)
    .where(and(eq(places.id, placeId), isNotNull(places.deletedAt)))
    .limit(1);

  if (!place) return { error: "Sitio no encontrado en la papelera." };

  const perms = await getPlacePermissions(currentUser, place);
  if (!perms.canDelete) {
    return { error: "No tienes permiso para restaurar este sitio." };
  }

  await db
    .update(places)
    .set({ deletedAt: null, updatedAt: new Date() })
    .where(eq(places.id, placeId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: placeId,
    action: "place_restored",
    metadata: { name: place.name, groupId: place.groupId },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
}

export async function purgePlaceAction(placeId: string): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [place] = await db
    .select()
    .from(places)
    .where(and(eq(places.id, placeId), isNotNull(places.deletedAt)))
    .limit(1);

  if (!place) return { error: "Sitio no encontrado en la papelera." };

  const perms = await getPlacePermissions(currentUser, place);
  if (!perms.canDelete) {
    return { error: "No tienes permiso para eliminar definitivamente este sitio." };
  }

  await db.delete(places).where(eq(places.id, placeId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: placeId,
    action: "place_purged",
    metadata: { name: place.name, groupId: place.groupId },
  });

  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
}

export async function getAllPlaces(
  userCoords?: UserCoordinates,
  options?: { forceAllForSuperAdmin?: boolean; explicitGroupId?: string | null }
): Promise<PlaceWithDetails[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  const hasCoords =
    userCoords &&
    typeof userCoords.latitude === "number" &&
    typeof userCoords.longitude === "number";

  const distanceExpr = hasCoords
    ? sql<number>`
        CASE 
          WHEN ${places.latitude} IS NOT NULL AND ${places.longitude} IS NOT NULL 
          THEN ST_Distance(
            ST_MakePoint(${places.longitude}, ${places.latitude})::geography,
            ST_MakePoint(${userCoords.longitude}, ${userCoords.latitude})::geography
          )
          ELSE NULL
        END
      `.as("distance_meters")
    : sql<null>`NULL`.as("distance_meters");

  const workspace = await getActiveWorkspace();
  const myGroupsMap = new Map(
    (workspace?.myGroups || []).map((g) => [g.id, g])
  );
  const adminGroupIds = new Set(
    (workspace?.myGroups || [])
      .filter((g) => g.isOwner || g.myRole === "admin")
      .map((g) => g.id)
  );

  const whereConditions = [isNull(places.deletedAt)];

  if (options?.forceAllForSuperAdmin && currentUser.role === "admin") {
    // Superadmin en /admin: visión global de todos los grupos + propios
    whereConditions.push(
      or(isNotNull(places.groupId), eq(places.createdById, currentUser.id))!
    );
  } else if (options?.explicitGroupId !== undefined) {
    if (options.explicitGroupId === null) {
      whereConditions.push(
        and(isNull(places.groupId), eq(places.createdById, currentUser.id))!
      );
    } else {
      const membership = await getGroupMembership(currentUser.id, options.explicitGroupId);
      if (!membership.isMember && currentUser.role !== "admin") return [];
      whereConditions.push(eq(places.groupId, options.explicitGroupId));
    }
  } else if (workspace) {
    if (workspace.mode === "personal") {
      whereConditions.push(
        and(isNull(places.groupId), eq(places.createdById, currentUser.id))!
      );
    } else if (workspace.mode === "group" && workspace.groupId) {
      whereConditions.push(eq(places.groupId, workspace.groupId));
    } else {
      // mode === 'all': mi Mapa Personal + todos mis grupos
      const myGroupIds = workspace.myGroups.map((g) => g.id);
      if (myGroupIds.length > 0) {
        whereConditions.push(
          or(
            and(isNull(places.groupId), eq(places.createdById, currentUser.id)),
            inArray(places.groupId, myGroupIds)
          )!
        );
      } else {
        whereConditions.push(
          and(isNull(places.groupId), eq(places.createdById, currentUser.id))!
        );
      }
    }
  } else {
    return [];
  }

  if (hasCoords && userCoords.radiusKm && userCoords.radiusKm > 0) {
    const radiusMeters = userCoords.radiusKm * 1000;
    whereConditions.push(
      sql`(
        (${places.latitude} IS NOT NULL AND ${places.longitude} IS NOT NULL AND ST_DWithin(
          ST_MakePoint(${places.longitude}, ${places.latitude})::geography,
          ST_MakePoint(${userCoords.longitude}, ${userCoords.latitude})::geography,
          ${radiusMeters}
        ))
        OR EXISTS (
          SELECT 1 FROM place_locations pl
          WHERE pl.place_id = ${places.id}
            AND pl.latitude IS NOT NULL
            AND pl.longitude IS NOT NULL
            AND ST_DWithin(
              ST_MakePoint(pl.longitude, pl.latitude)::geography,
              ST_MakePoint(${userCoords.longitude}, ${userCoords.latitude})::geography,
              ${radiusMeters}
            )
        )
      )`
    );
  }

  let query = db
    .select({
      place: places,
      createdByName: users.name,
      createdByUsername: users.username,
      groupName: sharingGroups.name,
      groupIcon: sharingGroups.icon,
      distanceMeters: distanceExpr,
    })
    .from(places)
    .innerJoin(users, eq(places.createdById, users.id))
    .leftJoin(sharingGroups, eq(places.groupId, sharingGroups.id));

  if (whereConditions.length > 0) {
    query = query.where(and(...whereConditions)) as typeof query;
  }

  const rows = await query.orderBy(
    hasCoords ? sql`distance_meters ASC NULLS LAST` : desc(places.createdAt)
  );

  if (rows.length === 0) {
    return [];
  }

  // Cargar en bloque (sin N+1) las 5 relaciones con inArray(..., placeIds)
  const placeIds = rows.map((r) => r.place.id);
  const [
    allUserPlaceRows,
    allOccasionRows,
    allTagRows,
    allCommentRows,
    allLocationRows,
    allDishRows,
    allDishVoteRows,
  ] = await Promise.all([
    db
      .select({
        placeId: userPlaces.placeId,
        userId: userPlaces.userId,
        personalStatus: userPlaces.personalStatus,
        rating: userPlaces.rating,
        favorite: userPlaces.favorite,
        privateNotes: userPlaces.privateNotes,
      })
      .from(userPlaces)
      .where(inArray(userPlaces.placeId, placeIds)),
    db
      .select({
        placeId: placeOccasions.placeId,
        occasion: placeOccasions.occasion,
      })
      .from(placeOccasions)
      .where(inArray(placeOccasions.placeId, placeIds)),
    db
      .select({
        placeId: placeTags.placeId,
        tag: placeTags.tag,
      })
      .from(placeTags)
      .where(inArray(placeTags.placeId, placeIds)),
    db
      .select({
        placeId: placeComments.placeId,
        content: placeComments.content,
        authorName: users.name,
        authorUsername: users.username,
      })
      .from(placeComments)
      .leftJoin(users, eq(placeComments.userId, users.id))
      .where(inArray(placeComments.placeId, placeIds)),
    db
      .select()
      .from(placeLocations)
      .where(inArray(placeLocations.placeId, placeIds))
      .orderBy(asc(placeLocations.createdAt)),
    db
      .select({
        id: placeDishes.id,
        placeId: placeDishes.placeId,
        name: placeDishes.name,
        normalizedName: placeDishes.normalizedName,
        createdAt: placeDishes.createdAt,
      })
      .from(placeDishes)
      .where(inArray(placeDishes.placeId, placeIds)),
    db
      .select({
        dishId: placeDishVotes.dishId,
      })
      .from(placeDishVotes)
      .innerJoin(placeDishes, eq(placeDishVotes.dishId, placeDishes.id))
      .where(inArray(placeDishes.placeId, placeIds)),
  ]);

  const dishVotesCountById = new Map<string, number>();
  for (const v of allDishVoteRows) {
    dishVotesCountById.set(v.dishId, (dishVotesCountById.get(v.dishId) || 0) + 1);
  }

  const dishesByPlace = new Map<
    string,
    Array<{ id: string; name: string; normalizedName: string; votesCount: number }>
  >();
  for (const d of allDishRows) {
    const list = dishesByPlace.get(d.placeId) || [];
    list.push({
      id: d.id,
      name: d.name,
      normalizedName: d.normalizedName,
      votesCount: dishVotesCountById.get(d.id) || 0,
    });
    dishesByPlace.set(d.placeId, list);
  }
  for (const [, list] of dishesByPlace) {
    list.sort((a, b) => b.votesCount - a.votesCount || a.name.localeCompare(b.name));
  }

  const pendingUsersByPlace = new Map<string, string[]>();
  const visitedUsersByPlace = new Map<string, string[]>();
  const favoriteUsersByPlace = new Map<string, string[]>();
  const highRatedUsersByPlace = new Map<string, string[]>();
  const ratingSumByPlace = new Map<string, number>();
  const ratingCountByPlace = new Map<string, number>();
  const myInteractionByPlace = new Map<
    string,
    {
      favorite: boolean;
      personalStatus: "pending" | "visited" | null;
      rating: number | null;
      privateNotes: string | null;
    }
  >();

  for (const row of allUserPlaceRows) {
    if (row.personalStatus === "pending") {
      const list = pendingUsersByPlace.get(row.placeId) || [];
      list.push(row.userId);
      pendingUsersByPlace.set(row.placeId, list);
    }
    if (row.personalStatus === "visited" || (row.rating !== null && row.rating > 0)) {
      const list = visitedUsersByPlace.get(row.placeId) || [];
      list.push(row.userId);
      visitedUsersByPlace.set(row.placeId, list);
    }
    if (row.favorite) {
      const list = favoriteUsersByPlace.get(row.placeId) || [];
      list.push(row.userId);
      favoriteUsersByPlace.set(row.placeId, list);
    }
    if (row.rating !== null && row.rating >= 8) {
      const list = highRatedUsersByPlace.get(row.placeId) || [];
      list.push(row.userId);
      highRatedUsersByPlace.set(row.placeId, list);
    }
    if (row.rating !== null && row.rating > 0) {
      ratingSumByPlace.set(row.placeId, (ratingSumByPlace.get(row.placeId) || 0) + row.rating);
      ratingCountByPlace.set(row.placeId, (ratingCountByPlace.get(row.placeId) || 0) + 1);
    }
    if (row.userId === currentUser.id) {
      myInteractionByPlace.set(row.placeId, {
        favorite: row.favorite,
        personalStatus: row.personalStatus as "pending" | "visited" | null,
        rating: row.rating,
        privateNotes: row.privateNotes,
      });
    }
  }

  const occasionsByPlace = new Map<string, string[]>();
  for (const row of allOccasionRows) {
    const list = occasionsByPlace.get(row.placeId) || [];
    list.push(row.occasion);
    occasionsByPlace.set(row.placeId, list);
  }

  const tagsByPlace = new Map<string, string[]>();
  for (const row of allTagRows) {
    const list = tagsByPlace.get(row.placeId) || [];
    list.push(row.tag);
    tagsByPlace.set(row.placeId, list);
  }

  const commentsByPlace = new Map<
    string,
    Array<{ content: string; authorName: string | null; authorUsername: string | null }>
  >();
  for (const row of allCommentRows) {
    const list = commentsByPlace.get(row.placeId) || [];
    list.push({
      content: row.content,
      authorName: row.authorName,
      authorUsername: row.authorUsername,
    });
    commentsByPlace.set(row.placeId, list);
  }

  const locationsByPlace = new Map<string, PlaceLocation[]>();
  for (const row of allLocationRows) {
    const list = locationsByPlace.get(row.placeId) || [];
    list.push(row);
    locationsByPlace.set(row.placeId, list);
  }

  // Ensamblado síncrono en memoria O(N)
  const placesWithDetails: PlaceWithDetails[] = rows.map(
    ({ place, createdByName, createdByUsername, groupName, groupIcon, distanceMeters }) => {
      const occs = occasionsByPlace.get(place.id) || [];
      const placeTagList = tagsByPlace.get(place.id) || [];
      const comments = commentsByPlace.get(place.id) || [];
      const extraLocations = locationsByPlace.get(place.id) || [];
      const myInteraction = myInteractionByPlace.get(place.id);

      let minDistanceMeters: number | null =
        distanceMeters !== null && distanceMeters !== undefined
          ? Math.round(Number(distanceMeters))
          : null;
      if (hasCoords && extraLocations.length > 0) {
        for (const loc of extraLocations) {
          if (loc.latitude != null && loc.longitude != null) {
            const locDist = Math.round(
              haversineMeters(
                userCoords.latitude,
                userCoords.longitude,
                loc.latitude,
                loc.longitude
              )
            );
            if (minDistanceMeters === null || locDist < minDistanceMeters) {
              minDistanceMeters = locDist;
            }
          }
        }
      }

      const isFavorite = myInteraction?.favorite ?? false;
      const personalStatus = myInteraction?.personalStatus ?? null;
      const rating = myInteraction?.rating ?? null;
      const privateNotes = myInteraction?.privateNotes ?? null;

      const placeVisitedUserIds = visitedUsersByPlace.get(place.id) || [];
      const placePendingUserIds = pendingUsersByPlace.get(place.id) || [];
      const placeFavoriteUserIds = favoriteUsersByPlace.get(place.id) || [];
      const placeHighRatedUserIds = highRatedUsersByPlace.get(place.id) || [];
      let experienceStatus: "visited_by_me" | "visited_by_others" | "untried" = "untried";

      if (personalStatus === "visited" || (rating !== null && rating > 0)) {
        experienceStatus = "visited_by_me";
      } else if (placeVisitedUserIds.length > 0) {
        experienceStatus = "visited_by_others";
      }

      const isAuthor = place.createdById === currentUser.id;
      const isGroupAdmin = Boolean(place.groupId && adminGroupIds.has(place.groupId));
      const isSuperAdmin = currentUser.role === "admin";
      const canEdit = !place.groupId
        ? isAuthor || isSuperAdmin
        : isAuthor || isGroupAdmin || isSuperAdmin;
      const canDelete = canEdit;

      const effectiveGroupName =
        groupName || (place.groupId ? myGroupsMap.get(place.groupId)?.name || null : null);
      const effectiveGroupIcon =
        groupIcon || (place.groupId ? myGroupsMap.get(place.groupId)?.icon || "🍻" : null);

      return {
        ...place,
        createdByName,
        createdByUsername:
          createdByUsername ||
          (createdByName ? createdByName.toLowerCase().replace(/\s+/g, "") : null),
        occasions: occs,
        tags: placeTagList,
        extraLocations,
        distanceMeters: minDistanceMeters,
        isFavorite,
        personalStatus,
        rating,
        privateNotes,
        commentsCount: comments.length,
        dishes: dishesByPlace.get(place.id) || [],
        commentsTexts: comments.map((c) => c.content).filter(Boolean),
        commentAuthors: Array.from(
          new Set(
            comments
              .flatMap((c) => [
                c.authorName || "",
                c.authorUsername || "",
                c.authorUsername ? `@${c.authorUsername}` : "",
              ])
              .filter(Boolean)
          )
        ),
        experienceStatus,
        groupName: effectiveGroupName,
        groupIcon: effectiveGroupIcon,
        canEdit,
        canDelete,
        pendingUserIds: placePendingUserIds,
        visitedUserIds: placeVisitedUserIds,
        favoriteUserIds: placeFavoriteUserIds,
        highRatedUserIds: placeHighRatedUserIds,
        groupRatingsCount: ratingCountByPlace.get(place.id) || 0,
        groupRatingAvg:
          (ratingCountByPlace.get(place.id) || 0) >= 2
            ? Math.round(
                ((ratingSumByPlace.get(place.id) || 0) / (ratingCountByPlace.get(place.id) || 1)) * 10
              ) / 10
            : null,
      };
    }
  );

  return placesWithDetails;
}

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

interface SpaceCandidateMatch {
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
async function findSpaceCandidateMatches(params: {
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
 * Fusión o agrupación administrativa de dos establecimientos dentro del mismo espacio
 * (permitido a Admins del grupo, al dueño en su Mapa Personal o al Superadmin).
 * Con `keepAddressAsBranch: true`, conserva la dirección del segundo sitio como sede adicional.
 */
async function mergeSinglePlaceIntoPrimary(
  primaryPlaceId: string,
  duplicate: Place,
  keepAddressAsBranch: boolean
): Promise<Place | null> {
  const duplicatePlaceId = duplicate.id;
  const [primary] = await db
    .select()
    .from(places)
    .where(eq(places.id, primaryPlaceId))
    .limit(1);
  if (!primary) return null;

  // 1. Comentarios compartidos -> local principal
  await db
    .update(placeComments)
    .set({ placeId: primaryPlaceId })
    .where(eq(placeComments.placeId, duplicatePlaceId));

  // 2. Estados, favoritos, notas privadas y puntuaciones -> fusionar por usuario
  const [primaryUserRows, dupUserRows] = await Promise.all([
    db.select().from(userPlaces).where(eq(userPlaces.placeId, primaryPlaceId)),
    db.select().from(userPlaces).where(eq(userPlaces.placeId, duplicatePlaceId)),
  ]);

  const primaryByUser = new Map(primaryUserRows.map((r) => [r.userId, r]));

  for (const dupRow of dupUserRows) {
    const existing = primaryByUser.get(dupRow.userId);
    if (!existing) {
      await db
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

      await db
        .update(userPlaces)
        .set({
          favorite: mergedFavorite,
          personalStatus: mergedStatus,
          rating: mergedRating,
          privateNotes: mergedNotes,
          updatedAt: new Date(),
        })
        .where(eq(userPlaces.id, existing.id));

      await db.delete(userPlaces).where(eq(userPlaces.id, dupRow.id));
    }
  }

  // 3. Ocasiones y etiquetas sin duplicar
  const [primaryOccs, dupOccs] = await Promise.all([
    db.select().from(placeOccasions).where(eq(placeOccasions.placeId, primaryPlaceId)),
    db.select().from(placeOccasions).where(eq(placeOccasions.placeId, duplicatePlaceId)),
  ]);
  const existingOccSet = new Set(primaryOccs.map((o) => o.occasion));
  const missingOccs = dupOccs
    .map((o) => o.occasion)
    .filter((occ) => !existingOccSet.has(occ));
  if (missingOccs.length > 0) {
    await db.insert(placeOccasions).values(
      Array.from(new Set(missingOccs)).map((occ) => ({
        placeId: primaryPlaceId,
        occasion: occ,
      }))
    );
  }

  const [primaryTags, dupTags] = await Promise.all([
    db.select().from(placeTags).where(eq(placeTags.placeId, primaryPlaceId)),
    db.select().from(placeTags).where(eq(placeTags.placeId, duplicatePlaceId)),
  ]);
  const existingTagSet = new Set(primaryTags.map((t) => t.tag));
  const missingTags = dupTags
    .map((t) => t.tag)
    .filter((t) => !existingTagSet.has(t));
  if (missingTags.length > 0) {
    await db.insert(placeTags).values(
      Array.from(new Set(missingTags)).map((t) => ({
        placeId: primaryPlaceId,
        tag: t,
      }))
    );
  }

  // 4. Listas y encuestas -> conservar pertenencia sin violar claves únicas
  const [primaryListRows, dupListRows, primaryPollRows, dupPollRows] = await Promise.all([
    db.select().from(placeListItems).where(eq(placeListItems.placeId, primaryPlaceId)),
    db.select().from(placeListItems).where(eq(placeListItems.placeId, duplicatePlaceId)),
    db.select().from(groupPollOptions).where(eq(groupPollOptions.placeId, primaryPlaceId)),
    db.select().from(groupPollOptions).where(eq(groupPollOptions.placeId, duplicatePlaceId)),
  ]);

  const primaryListIds = new Set(primaryListRows.map((i) => i.listId));
  for (const item of dupListRows) {
    if (!primaryListIds.has(item.listId)) {
      primaryListIds.add(item.listId);
      await db
        .update(placeListItems)
        .set({ placeId: primaryPlaceId })
        .where(eq(placeListItems.id, item.id));
    }
  }

  const primaryPollIds = new Set(primaryPollRows.map((o) => o.pollId));
  for (const opt of dupPollRows) {
    if (!primaryPollIds.has(opt.pollId)) {
      primaryPollIds.add(opt.pollId);
      await db
        .update(groupPollOptions)
        .set({ placeId: primaryPlaceId })
        .where(eq(groupPollOptions.id, opt.id));
    }
  }

  // 5. Direcciones adicionales / sucursales en place_locations
  const [primaryLocs, dupLocs] = await Promise.all([
    db.select().from(placeLocations).where(eq(placeLocations.placeId, primaryPlaceId)),
    db.select().from(placeLocations).where(eq(placeLocations.placeId, duplicatePlaceId)),
  ]);

  if (keepAddressAsBranch) {
    const knownLocations = [primary, ...primaryLocs];
    for (const loc of dupLocs) {
      if (!isLocationAlreadyPresent(knownLocations, loc)) {
        knownLocations.push(loc);
        await db
          .update(placeLocations)
          .set({ placeId: primaryPlaceId })
          .where(eq(placeLocations.id, loc.id));
      } else {
        await db.delete(placeLocations).where(eq(placeLocations.id, loc.id));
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
      await db.insert(placeLocations).values({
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
    // Aun en fusión, conservar sedes extra previas que tuviera alguno de los dos si no coinciden
    const knownLocations = [primary, ...primaryLocs];
    for (const loc of dupLocs) {
      if (!isLocationAlreadyPresent(knownLocations, loc)) {
        knownLocations.push(loc);
        await db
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

  const [updatedPrimary] = await db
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

  await db.delete(placeListItems).where(eq(placeListItems.placeId, duplicatePlaceId));
  await db.delete(groupPollOptions).where(eq(groupPollOptions.placeId, duplicatePlaceId));
  await db.delete(placeLocations).where(eq(placeLocations.placeId, duplicatePlaceId));
  await db.delete(placeOccasions).where(eq(placeOccasions.placeId, duplicatePlaceId));
  await db.delete(placeTags).where(eq(placeTags.placeId, duplicatePlaceId));
  await db.delete(places).where(eq(places.id, duplicatePlaceId));

  return updatedPrimary ?? primary;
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

  if (primary.groupId !== duplicate.groupId) {
    return {
      error: "Solo se pueden agrupar o fusionar establecimientos que pertenezcan al mismo espacio o grupo.",
    };
  }

  const primaryPerms = await getPlacePermissions(currentUser, primary);
  const canManageSpace = primary.groupId
    ? primaryPerms.isGroupAdmin || currentUser.role === "admin"
    : primary.createdById === currentUser.id || currentUser.role === "admin";
  if (!canManageSpace) {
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

/**
 * Agrupa o fusiona múltiples establecimientos dentro de una sola ficha principal en una
 * única operación, conservando sus direcciones como sucursales cuando `keepAddressAsBranch` es true.
 */
export async function mergeMultiplePlacesAction(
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
    return { error: "No tienes permiso para añadir direcciones a este establecimiento." };
  }

  if (
    payload.latitude === null ||
    isNaN(payload.latitude) ||
    payload.longitude === null ||
    isNaN(payload.longitude)
  ) {
    return { error: "Las coordenadas de la nueva sede son obligatorias." };
  }

  const address = payload.address?.trim() || null;
  const city = payload.city?.trim() || null;
  const country = payload.country?.trim() || parseCityCountry(city, address).country || null;
  const googleMapsUrl = payload.googleMapsUrl?.trim() || null;
  const mapsUrlKey = normalizeMapsUrlKey(googleMapsUrl);
  const googlePlaceId = payload.googlePlaceId?.trim() || null;
  const label = payload.label?.trim() || city || null;

  const existingLocs = await db
    .select()
    .from(placeLocations)
    .where(eq(placeLocations.placeId, placeId));

  if (
    isLocationAlreadyPresent([existing, ...existingLocs], {
      address,
      city,
      latitude: payload.latitude,
      longitude: payload.longitude,
      googleMapsUrl,
      mapsUrlKey,
      googlePlaceId,
    })
  ) {
    return { error: "Esta dirección o ubicación ya está registrada en este establecimiento." };
  }

  const [inserted] = await db
    .insert(placeLocations)
    .values({
      placeId,
      label,
      address,
      city,
      country,
      latitude: payload.latitude,
      longitude: payload.longitude,
      googleMapsUrl,
      mapsUrlKey,
      googlePlaceId,
    })
    .returning();

  await db
    .update(places)
    .set({ updatedAt: new Date() })
    .where(eq(places.id, placeId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: placeId,
    action: "place_location_added",
    metadata: { name: existing.name, city, address },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true, location: inserted };
}

/**
 * Elimina una dirección / sede adicional de un establecimiento.
 */
export async function deletePlaceLocationAction(
  placeId: string,
  locationId: string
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
    return { error: "No tienes permiso para eliminar direcciones de este establecimiento." };
  }

  await db
    .delete(placeLocations)
    .where(and(eq(placeLocations.id, locationId), eq(placeLocations.placeId, placeId)));

  await db
    .update(places)
    .set({ updatedAt: new Date() })
    .where(eq(places.id, placeId));

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
}

/**
 * Intercambia una sede secundaria con la sede principal de un establecimiento.
 */
export async function promotePlaceLocationAction(
  placeId: string,
  locationId: string
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para editar un sitio." };
  }

  const [[existing], [branch]] = await Promise.all([
    db.select().from(places).where(and(eq(places.id, placeId), isNull(places.deletedAt))).limit(1),
    db
      .select()
      .from(placeLocations)
      .where(and(eq(placeLocations.id, locationId), eq(placeLocations.placeId, placeId)))
      .limit(1),
  ]);

  if (!existing || !branch) {
    return { error: "Dirección o establecimiento no encontrado." };
  }

  const perms = await getPlacePermissions(currentUser, existing);
  if (!perms.canEdit) {
    return { error: "No tienes permiso para editar este establecimiento." };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(placeLocations)
      .set({
        label: existing.city || null,
        address: existing.address,
        city: existing.city,
        country: existing.country,
        latitude: existing.latitude,
        longitude: existing.longitude,
        googleMapsUrl: existing.googleMapsUrl,
        mapsUrlKey: existing.mapsUrlKey,
        googlePlaceId: existing.googlePlaceId,
      })
      .where(eq(placeLocations.id, branch.id));

    await tx
      .update(places)
      .set({
        address: branch.address,
        city: branch.city,
        country: branch.country,
        latitude: branch.latitude,
        longitude: branch.longitude,
        googleMapsUrl: branch.googleMapsUrl,
        mapsUrlKey: branch.mapsUrlKey,
        googlePlaceId: branch.googlePlaceId,
        updatedAt: new Date(),
      })
      .where(eq(places.id, existing.id));
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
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

export interface DismissedPlaceMatch {
  placeAId: string;
  placeBId: string;
  kind: PlaceMatchDismissalKind;
}

/**
 * Obtiene los pares de coincidencias omitidas en Salud de datos cuyos dos locales
 * pertenecen al conjunto de sitios consultado.
 */
export async function getDismissedPlaceMatchesForPlaces(
  placeIds: string[]
): Promise<DismissedPlaceMatch[]> {
  await runMigrations();
  if (placeIds.length === 0) return [];
  try {
    const rows = await db
      .select({
        placeAId: placeMatchDismissals.placeAId,
        placeBId: placeMatchDismissals.placeBId,
        kind: placeMatchDismissals.kind,
      })
      .from(placeMatchDismissals)
      .where(
        and(
          inArray(placeMatchDismissals.placeAId, placeIds),
          inArray(placeMatchDismissals.placeBId, placeIds)
        )
      );

    return rows.map((r) => ({
      placeAId: r.placeAId,
      placeBId: r.placeBId,
      kind: r.kind === "duplicate" ? "duplicate" : "same_name",
    }));
  } catch {
    return [];
  }
}

async function canAdministerHealthPair(
  currentUserId: string,
  isGlobalAdmin: boolean,
  pA: { id: string; groupId: string | null; createdById: string } | undefined,
  pB: { id: string; groupId: string | null; createdById: string } | undefined,
  groupAdminCache: Map<string, boolean>
): Promise<boolean> {
  if (!pA || !pB) return false;
  if (pA.groupId !== pB.groupId) return false;
  if (pA.groupId === null && pA.createdById !== pB.createdById) return false;

  if (isGlobalAdmin) return true;
  if (pA.groupId === null) {
    return pA.createdById === currentUserId;
  }

  const cached = groupAdminCache.get(pA.groupId);
  if (cached !== undefined) return cached;
  const membership = await getGroupMembership(currentUserId, pA.groupId);
  groupAdminCache.set(pA.groupId, membership.isGroupAdmin);
  return membership.isGroupAdmin;
}

/**
 * Omite de forma persistente uno o varios pares de coincidencias (mismo nombre o duplicado)
 * para que dejen de aparecer en Salud de datos para los administradores del espacio.
 */
export async function dismissPlaceHealthMatchesAction(
  pairs: Array<{ placeAId: string; placeBId: string; kind: PlaceMatchDismissalKind }>
): Promise<{ success?: boolean; dismissed?: DismissedPlaceMatch[]; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión" };
  }

  const validInput = pairs.filter(
    (p) =>
      p.placeAId &&
      p.placeBId &&
      p.placeAId !== p.placeBId &&
      (p.kind === "same_name" || p.kind === "duplicate")
  );
  if (validInput.length === 0) {
    return { error: "No hay coincidencias válidas para omitir" };
  }

  const uniquePlaceIds = Array.from(
    new Set(validInput.flatMap((p) => [p.placeAId, p.placeBId]))
  );
  const placeRows = await db
    .select({
      id: places.id,
      groupId: places.groupId,
      createdById: places.createdById,
    })
    .from(places)
    .where(inArray(places.id, uniquePlaceIds));

  const placeMap = new Map(placeRows.map((p) => [p.id, p]));
  const isGlobalAdmin = currentUser.role === "admin";
  const groupAdminCache = new Map<string, boolean>();
  const canonicalMap = new Map<string, DismissedPlaceMatch>();

  for (const item of validInput) {
    const pA = placeMap.get(item.placeAId);
    const pB = placeMap.get(item.placeBId);
    const allowed = await canAdministerHealthPair(
      currentUser.id,
      isGlobalAdmin,
      pA,
      pB,
      groupAdminCache
    );
    if (!allowed) {
      return { error: "No tienes permisos para omitir esta coincidencia" };
    }
    const [a, b] = canonicalPairIds(item.placeAId, item.placeBId);
    canonicalMap.set(`${a}::${b}::${item.kind}`, {
      placeAId: a,
      placeBId: b,
      kind: item.kind,
    });
  }

  const canonicalPairs = Array.from(canonicalMap.values());
  if (canonicalPairs.length === 0) {
    return { error: "No hay coincidencias válidas para omitir" };
  }

  await db
    .insert(placeMatchDismissals)
    .values(
      canonicalPairs.map((pair) => ({
        placeAId: pair.placeAId,
        placeBId: pair.placeBId,
        kind: pair.kind,
        dismissedById: currentUser.id,
      }))
    )
    .onConflictDoNothing();

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: canonicalPairs[0].placeAId,
    action: "place_health_match_dismissed",
    metadata: { count: canonicalPairs.length, pairs: canonicalPairs },
  });

  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true, dismissed: canonicalPairs };
}

/**
 * Restaura un par previamente omitido en Salud de datos para que vuelva a evaluarse.
 */
export async function restorePlaceHealthMatchAction(
  placeAId: string,
  placeBId: string,
  kind: PlaceMatchDismissalKind
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión" };
  }
  if (!placeAId || !placeBId || placeAId === placeBId) {
    return { error: "Par de sitios no válido" };
  }
  if (kind !== "same_name" && kind !== "duplicate") {
    return { error: "Tipo de coincidencia no válido" };
  }

  const isGlobalAdmin = currentUser.role === "admin";
  if (!isGlobalAdmin) {
    const placeRows = await db
      .select({
        id: places.id,
        groupId: places.groupId,
        createdById: places.createdById,
      })
      .from(places)
      .where(inArray(places.id, [placeAId, placeBId]));
    const placeMap = new Map(placeRows.map((p) => [p.id, p]));
    const allowed = await canAdministerHealthPair(
      currentUser.id,
      false,
      placeMap.get(placeAId),
      placeMap.get(placeBId),
      new Map<string, boolean>()
    );
    if (!allowed) {
      return { error: "No tienes permisos para restaurar esta coincidencia" };
    }
  }

  const [a, b] = canonicalPairIds(placeAId, placeBId);
  await db
    .delete(placeMatchDismissals)
    .where(
      and(
        eq(placeMatchDismissals.placeAId, a),
        eq(placeMatchDismissals.placeBId, b),
        eq(placeMatchDismissals.kind, kind)
      )
    );

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: a,
    action: "place_health_match_restored",
    metadata: { placeAId: a, placeBId: b, kind },
  });

  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
}
