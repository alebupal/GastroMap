export interface RoutableStop {
  latitude: number | null;
  longitude: number | null;
  dayLabel?: string | null;
}

/**
 * Entero aleatorio uniforme en `[0, maxExclusive)` usando CSPRNG (`crypto.getRandomValues`)
 * manteniendo el módulo libre de imports internos para tests Node ESM directos.
 */
function secureRandomInt(maxExclusive: number): number {
  const max = Math.floor(maxExclusive);
  if (!Number.isFinite(max) || max <= 1) {
    return 0;
  }
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== "function") {
    throw new Error("Crypto getRandomValues is not available in this environment");
  }
  const range = 0x1_0000_0000;
  if (max > range) {
    throw new RangeError("maxExclusive exceeds 32-bit range");
  }
  const limit = range - (range % max);
  const buf = new Uint32Array(1);
  let value = 0;
  do {
    cryptoApi.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % max;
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

export function formatDurationCompact(minutes: number): string {
  const safeMin = Math.max(1, Math.round(minutes));
  if (safeMin < 60) return `${safeMin} min`;
  const h = Math.floor(safeMin / 60);
  const m = safeMin % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/**
 * Calcula siempre ambas estimaciones (a pie y en coche) junto a su texto compacto.
 */
export function getTravelTimeEstimates(meters: number): {
  walkMinutes: number;
  driveMinutes: number;
  walkText: string;
  driveText: string;
} {
  const safeMeters = Math.max(0, meters);
  const walkMinutes = Math.max(1, Math.round(safeMeters / 75));
  const driveMinutes =
    safeMeters <= 10000
      ? Math.max(1, Math.round(safeMeters / 500))
      : Math.max(1, Math.round(safeMeters / 950));
  return {
    walkMinutes,
    driveMinutes,
    walkText: formatDurationCompact(walkMinutes),
    driveText: formatDurationCompact(driveMinutes),
  };
}

/**
 * Estima el tiempo de desplazamiento en minutos a pie (<= 2.5 km) o en coche (> 2.5 km).
 */
export function formatTravelTimeEstimate(meters: number): {
  minutes: number;
  mode: "walk" | "drive";
} {
  const safeMeters = Math.max(0, meters);
  if (safeMeters <= 2500) {
    return {
      mode: "walk",
      minutes: Math.max(1, Math.round(safeMeters / 75)),
    };
  }
  return {
    mode: "drive",
    minutes: Math.max(4, Math.round(safeMeters / 500)),
  };
}

export interface ChainablePlace {
  id: string;
  occasions: string[];
  latitude: number | null;
  longitude: number | null;
  isClosed?: boolean;
}

export interface ChainedPlanStop<T extends ChainablePlace> {
  occasionId: string;
  place: T;
  legMetersFromPrev: number | null;
}

export interface ChainedPlanResult<T extends ChainablePlace> {
  stops: Array<ChainedPlanStop<T>>;
  totalMeters: number;
}

function hasValidCoords(p: { latitude: number | null; longitude: number | null }): boolean {
  return (
    typeof p.latitude === "number" &&
    typeof p.longitude === "number" &&
    Number.isFinite(p.latitude) &&
    Number.isFinite(p.longitude)
  );
}

/**
 * Construye un plan encadenado de 2 o 3 locales según ocasiones consecutivas
 * minimizando la distancia entre paradas consecutivas (ideal para ir andando).
 */
export function buildChainedPlan<T extends ChainablePlace>(
  places: ReadonlyArray<T>,
  occasionSteps: ReadonlyArray<string>,
  pickIndex?: number
): ChainedPlanResult<T> | null {
  const steps = occasionSteps.filter(Boolean).slice(0, 3);
  if (steps.length < 2) return null;

  const activePlaces = places.filter((p) => !p.isClosed);
  const pools = steps.map((occ) =>
    activePlaces.filter((p) => p.occasions.includes(occ)).slice(0, 35)
  );
  if (pools.some((pool) => pool.length === 0)) return null;

  interface CandidateChain {
    items: T[];
    legs: Array<number | null>;
    totalMeters: number;
    score: number;
  }

  const candidates: CandidateChain[] = [];

  if (pools.length === 2) {
    for (const p0 of pools[0]) {
      for (const p1 of pools[1]) {
        if (p1.id === p0.id) continue;
        let leg1: number | null = null;
        let score = 0;
        if (hasValidCoords(p0) && hasValidCoords(p1)) {
          leg1 = Math.round(
            haversineMeters(
              p0.latitude as number,
              p0.longitude as number,
              p1.latitude as number,
              p1.longitude as number
            )
          );
          score = leg1 + (leg1 > 2500 ? 15000 : 0);
        } else {
          score = 40000;
        }
        candidates.push({
          items: [p0, p1],
          legs: [null, leg1],
          totalMeters: leg1 ?? 0,
          score,
        });
      }
    }
  } else if (pools.length === 3) {
    for (const p0 of pools[0]) {
      for (const p1 of pools[1]) {
        if (p1.id === p0.id) continue;
        let leg1: number | null = null;
        let score1 = 0;
        if (hasValidCoords(p0) && hasValidCoords(p1)) {
          leg1 = Math.round(
            haversineMeters(
              p0.latitude as number,
              p0.longitude as number,
              p1.latitude as number,
              p1.longitude as number
            )
          );
          score1 = leg1 + (leg1 > 2500 ? 15000 : 0);
        } else {
          score1 = 40000;
        }
        for (const p2 of pools[2]) {
          if (p2.id === p0.id || p2.id === p1.id) continue;
          let leg2: number | null = null;
          let score2 = 0;
          if (hasValidCoords(p1) && hasValidCoords(p2)) {
            leg2 = Math.round(
              haversineMeters(
                p1.latitude as number,
                p1.longitude as number,
                p2.latitude as number,
                p2.longitude as number
              )
            );
            score2 = leg2 + (leg2 > 2500 ? 15000 : 0);
          } else {
            score2 = 40000;
          }
          candidates.push({
            items: [p0, p1, p2],
            legs: [null, leg1, leg2],
            totalMeters: (leg1 ?? 0) + (leg2 ?? 0),
            score: score1 + score2,
          });
        }
      }
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => a.score - b.score || a.totalMeters - b.totalMeters);
  const topCount = Math.min(8, candidates.length);
  const topPool = candidates.slice(0, topCount);
  const chosenIdx =
    typeof pickIndex === "number" && Number.isFinite(pickIndex)
      ? Math.abs(Math.floor(pickIndex)) % topPool.length
      : secureRandomInt(Math.min(5, topPool.length));
  const chosen = topPool[chosenIdx];

  return {
    stops: chosen.items.map((place, i) => ({
      occasionId: steps[i],
      place,
      legMetersFromPrev: chosen.legs[i],
    })),
    totalMeters: chosen.totalMeters,
  };
}
