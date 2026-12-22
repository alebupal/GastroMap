export interface LocalPlaceRecord {
  id: string;
  name: string;
  description?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  lat: number;
  lng: number;
  priceRange?: string | null;
  googleMapsUrl?: string | null;
  isClosed?: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  status: "pending" | "visited";
  personalRating?: number | null;
  isFavorite?: boolean;
  privateNotes?: string | null;
  occasions?: string[];
  tags?: string[];
  dishes?: string[];
}

export interface LocalListRecord {
  id: string;
  name: string;
  description?: string | null;
  icon: string;
  placeIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface LocalExportBackup {
  version: number;
  exportedAt: string;
  source: "android-local";
  places: LocalPlaceRecord[];
  lists: LocalListRecord[];
}

/**
 * Interfaz común para operaciones personales (implementable en Servidor o SQLite Local).
 */
export interface PersonalDataClient {
  listPlaces(options?: {
    nearLat?: number;
    nearLng?: number;
    maxDistanceKm?: number;
    includeDeleted?: boolean;
  }): Promise<Array<LocalPlaceRecord & { distanceKm?: number }>>;
  upsertPlace(place: LocalPlaceRecord): Promise<LocalPlaceRecord>;
  softDeletePlace(placeId: string): Promise<void>;
  exportBackup(): Promise<LocalExportBackup>;
  importBackup(backup: LocalExportBackup): Promise<{ importedPlaces: number; importedLists: number }>;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Filtra y ordena sitios locales por distancia Haversine sin depender de PostGIS.
 */
export function filterLocalPlacesByRadius(
  places: LocalPlaceRecord[],
  options?: {
    nearLat?: number;
    nearLng?: number;
    maxDistanceKm?: number;
    includeDeleted?: boolean;
  }
): Array<LocalPlaceRecord & { distanceKm?: number }> {
  const includeDeleted = Boolean(options?.includeDeleted);
  const hasCenter =
    typeof options?.nearLat === "number" &&
    Number.isFinite(options.nearLat) &&
    typeof options?.nearLng === "number" &&
    Number.isFinite(options.nearLng);

  const enriched = places
    .filter((p) => includeDeleted || !p.deletedAt)
    .map((place): LocalPlaceRecord & { distanceKm?: number } => {
      if (!hasCenter) return { ...place };
      const distanceKm = haversineKm(
        options!.nearLat!,
        options!.nearLng!,
        place.lat,
        place.lng
      );
      return { ...place, distanceKm };
    });

  const filtered =
    hasCenter && typeof options?.maxDistanceKm === "number" && options.maxDistanceKm > 0
      ? enriched.filter((p) => (p.distanceKm ?? Infinity) <= options.maxDistanceKm!)
      : enriched;

  if (hasCenter) {
    return filtered.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  }
  return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/**
 * Construye el payload JSON estándar para migrar un Mapa Personal local a un servidor GastroMap.
 */
export function buildServerMigrationPayload(
  places: LocalPlaceRecord[],
  lists: LocalListRecord[] = []
): LocalExportBackup {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    source: "android-local",
    places: places.filter((p) => !p.deletedAt),
    lists,
  };
}

/**
 * Convierte registros locales al formato ImportPlacePayload esperado por importPlacesAction.
 */
export function mapLocalPlacesToImportPayload(places: LocalPlaceRecord[]) {
  return places
    .filter((p) => !p.deletedAt && Boolean(p.name?.trim()))
    .map((p) => ({
      name: p.name.trim(),
      city: p.city ?? null,
      address: p.address ?? null,
      latitude: Number.isFinite(p.lat) ? p.lat : null,
      longitude: Number.isFinite(p.lng) ? p.lng : null,
      priceRange: p.priceRange ?? undefined,
      googleMapsUrl: p.googleMapsUrl ?? null,
      notes: p.privateNotes ?? p.description ?? null,
      occasions: p.occasions ?? [],
      tags: p.tags ?? [],
      personalStatus: p.status,
    }));
}
