import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { places, placeLocations, type PlaceLocation } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { getPlacePermissions } from "@/lib/workspace";
import { isLocationAlreadyPresent, normalizeMapsUrlKey } from "@/lib/place-identity";
import { parseCityCountry } from "@/lib/location";

export async function addPlaceLocationImpl(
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
    !Number.isFinite(payload.latitude) ||
    payload.latitude < -90 ||
    payload.latitude > 90 ||
    payload.longitude === null ||
    !Number.isFinite(payload.longitude) ||
    payload.longitude < -180 ||
    payload.longitude > 180
  ) {
    return { error: "Las coordenadas de la nueva sede no son válidas." };
  }

  const address = payload.address?.trim()?.slice(0, 300) || null;
  const city = payload.city?.trim()?.slice(0, 100) || null;
  const country =
    (payload.country?.trim() || parseCityCountry(city, address).country || null)?.slice(0, 100) ||
    null;
  let googleMapsUrl: string | null = null;
  const rawMapsUrl = payload.googleMapsUrl?.trim() || "";
  if (rawMapsUrl) {
    if (rawMapsUrl.length > 2048) {
      return { error: "La URL de Google Maps es demasiado larga." };
    }
    try {
      const parsed = new URL(rawMapsUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { error: "La URL de Google Maps debe empezar por http:// o https://." };
      }
      googleMapsUrl = rawMapsUrl;
    } catch {
      return { error: "La URL de Google Maps no es válida." };
    }
  }
  const mapsUrlKey = normalizeMapsUrlKey(googleMapsUrl);
  const googlePlaceId = payload.googlePlaceId?.trim()?.slice(0, 255) || null;
  const label = (payload.label?.trim() || city || null)?.slice(0, 120) || null;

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

export async function deletePlaceLocationImpl(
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

export async function promotePlaceLocationImpl(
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
