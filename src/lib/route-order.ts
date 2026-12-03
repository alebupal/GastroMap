export interface RoutableStop {
  latitude: number | null;
  longitude: number | null;
  dayLabel?: string | null;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function orderSegmentByNearest<T extends RoutableStop>(segment: T[]): T[] {
  const withCoords = segment.filter(
    (s) =>
      typeof s.latitude === "number" &&
      typeof s.longitude === "number" &&
      Number.isFinite(s.latitude) &&
      Number.isFinite(s.longitude)
  );
  const withoutCoords = segment.filter(
    (s) =>
      !(
        typeof s.latitude === "number" &&
        typeof s.longitude === "number" &&
        Number.isFinite(s.latitude) &&
        Number.isFinite(s.longitude)
      )
  );

  if (withCoords.length <= 2) {
    return [...withCoords, ...withoutCoords];
  }

  const ordered: T[] = [withCoords[0]];
  const remaining = withCoords.slice(1);

  while (remaining.length > 0) {
    const current = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const dist = haversineMeters(
        current.latitude as number,
        current.longitude as number,
        candidate.latitude as number,
        candidate.longitude as number
      );
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }

    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }

  return [...ordered, ...withoutCoords];
}

/**
 * Reordena paradas por cercanía geográfica (algoritmo greedy del vecino más próximo).
 * Si las paradas tienen días asignados (`dayLabel`), optimiza la ruta dentro de cada día
 * manteniendo el orden de aparición de las jornadas (y dejando al final las paradas sin día).
 */
export function optimizeStopsByProximity<T extends RoutableStop>(items: T[]): T[] {
  if (items.length <= 2) return [...items];

  const hasDays = items.some((it) => Boolean(it.dayLabel?.trim()));
  if (!hasDays) {
    return orderSegmentByNearest(items);
  }

  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = item.dayLabel?.trim() || "";
    const list = groups.get(key) || [];
    list.push(item);
    groups.set(key, list);
  }

  const dayKeys = Array.from(groups.keys()).filter(Boolean);
  if (groups.has("")) {
    dayKeys.push("");
  }

  const result: T[] = [];
  for (const key of dayKeys) {
    const groupItems = groups.get(key) || [];
    result.push(...orderSegmentByNearest(groupItems));
  }
  return result;
}

/**
 * Construye un enlace oficial de Google Maps con ruta multi-parada (`origin`, `destination` y hasta 9 `waypoints`).
 * Devuelve `null` si hay menos de 2 paradas con coordenadas válidas.
 */
export function buildGoogleMapsRouteUrl(
  items: ReadonlyArray<Pick<RoutableStop, "latitude" | "longitude">>
): string | null {
  const mappable = items.filter(
    (item) =>
      typeof item.latitude === "number" &&
      typeof item.longitude === "number" &&
      Number.isFinite(item.latitude) &&
      Number.isFinite(item.longitude)
  );
  if (mappable.length < 2) return null;

  const limited = mappable.slice(0, 11);
  const first = limited[0];
  const last = limited[limited.length - 1];
  const waypoints = limited
    .slice(1, -1)
    .map((p) => `${p.latitude},${p.longitude}`)
    .join("|");

  const params = new URLSearchParams({
    api: "1",
    origin: `${first.latitude},${first.longitude}`,
    destination: `${last.latitude},${last.longitude}`,
  });
  if (waypoints) params.set("waypoints", waypoints);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
