export interface FocusablePlaceLocation {
  id: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
}

export interface FocusablePlace {
  id: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  extraLocations?: FocusablePlaceLocation[];
}

export type MapFocusResolution =
  | {
      mode: "point";
      lat: number;
      lng: number;
      markerKey: string;
    }
  | {
      mode: "bounds";
      points: Array<[number, number]>;
      markerKeys: string[];
    };

function toFiniteCoord(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number.parseFloat(String(value));
  return Number.isFinite(num) ? num : null;
}

/**
 * Resuelve las coordenadas objetivo en el mapa para un local o una de sus sedes agrupadas.
 * Soporta clave principal (`<placeId>`), sede concreta (`<placeId>::loc::<locId>`)
 * y encuadre completo de todas las sedes (`<placeId>::all`).
 */
export function resolveMapFocusTarget(
  places: FocusablePlace[],
  placeId: string,
  targetKey?: string | null
): MapFocusResolution | null {
  const place = places.find((item) => item.id === placeId);
  if (!place) return null;

  const effectiveKey = targetKey?.trim() || place.id;
  const primaryLat = toFiniteCoord(place.latitude);
  const primaryLng = toFiniteCoord(place.longitude);
  const extraEntries = (place.extraLocations || [])
    .map((loc) => ({
      id: loc.id,
      lat: toFiniteCoord(loc.latitude),
      lng: toFiniteCoord(loc.longitude),
    }))
    .filter(
      (loc): loc is { id: string; lat: number; lng: number } =>
        loc.lat !== null && loc.lng !== null
    );

  if (effectiveKey === `${place.id}::all`) {
    const points: Array<[number, number]> = [];
    const markerKeys: string[] = [];
    if (primaryLat !== null && primaryLng !== null) {
      points.push([primaryLat, primaryLng]);
      markerKeys.push(place.id);
    }
    for (const extra of extraEntries) {
      points.push([extra.lat, extra.lng]);
      markerKeys.push(`${place.id}::loc::${extra.id}`);
    }
    if (points.length === 0) return null;
    if (points.length === 1) {
      return {
        mode: "point",
        lat: points[0][0],
        lng: points[0][1],
        markerKey: markerKeys[0],
      };
    }
    return { mode: "bounds", points, markerKeys };
  }

  const branchPrefix = `${place.id}::loc::`;
  if (effectiveKey.startsWith(branchPrefix)) {
    const branchId = effectiveKey.slice(branchPrefix.length);
    const branch = extraEntries.find((item) => item.id === branchId);
    if (branch) {
      return {
        mode: "point",
        lat: branch.lat,
        lng: branch.lng,
        markerKey: `${place.id}::loc::${branch.id}`,
      };
    }
  }

  if (primaryLat !== null && primaryLng !== null) {
    return {
      mode: "point",
      lat: primaryLat,
      lng: primaryLng,
      markerKey: place.id,
    };
  }

  if (extraEntries.length > 0) {
    return {
      mode: "point",
      lat: extraEntries[0].lat,
      lng: extraEntries[0].lng,
      markerKey: `${place.id}::loc::${extraEntries[0].id}`,
    };
  }

  return null;
}
