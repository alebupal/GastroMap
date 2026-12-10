export type ExploreSortMode = "recent" | "trending" | "top";
export type ExploreTimeRange = "day" | "week" | "month" | "year" | "all";

export interface ExplorePublicListEntry {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  shareSlug: string;
  createdAt: string;
  authorName: string;
  authorUsername: string | null;
  groupName: string | null;
  groupIcon: string | null;
  stopsCount: number;
  hasItinerary: boolean;
  daysCount: number;
  cities: string[];
  previewNames: string[];
  upvotesCount: number;
  votesInRange: number;
  userHasVoted: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Calcula el inicio de la ventana temporal para filtrar votos/actividad en Explorar.
 */
export function getExploreWindowStart(
  range: ExploreTimeRange,
  now: Date = new Date()
): Date | null {
  if (range === "all") return null;
  const nowMs = now.getTime();
  switch (range) {
    case "day":
      return new Date(nowMs - DAY_MS);
    case "week":
      return new Date(nowMs - 7 * DAY_MS);
    case "month":
      return new Date(nowMs - 30 * DAY_MS);
    case "year":
      return new Date(nowMs - 365 * DAY_MS);
    default:
      return null;
  }
}

/**
 * Calcula una puntuación de tendencia equilibrando votos recientes dentro de la ventana,
 * votos totales, riqueza de paradas y recencia temporal de la lista.
 */
export function computeExploreTrendingScore(
  entry: {
    upvotesCount: number;
    votesInRange: number;
    stopsCount: number;
    createdAt: string | Date;
  },
  now: Date = new Date()
): number {
  const createdMs = new Date(entry.createdAt).getTime();
  const ageHours = Number.isFinite(createdMs)
    ? Math.max(0, (now.getTime() - createdMs) / 3_600_000)
    : 720;

  const momentum = entry.votesInRange * 3 + entry.upvotesCount * 0.75 + Math.min(entry.stopsCount, 12) * 0.15;
  return (momentum + 0.5) / Math.pow(ageHours + 2, 1.15);
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Filtra y ordena listas públicas según criterio (Recientes, En tendencia, Top),
 * ventana temporal, búsqueda de texto y filtro opcional de itinerarios por días.
 */
export function sortAndFilterExploreLists<T extends ExplorePublicListEntry>(
  lists: T[],
  options?: {
    sort?: ExploreSortMode;
    range?: ExploreTimeRange;
    query?: string;
    onlyItinerary?: boolean;
    now?: Date;
  }
): T[] {
  const sort = options?.sort ?? "trending";
  const range = options?.range ?? "all";
  const onlyItinerary = Boolean(options?.onlyItinerary);
  const now = options?.now ?? new Date();
  const windowStart = getExploreWindowStart(range, now);
  const queryNorm = normalizeText(options?.query || "");

  const filtered = lists.filter((item) => {
    if (onlyItinerary && !item.hasItinerary) {
      return false;
    }
    if (queryNorm) {
      const haystack = normalizeText(
        [
          item.name,
          item.description || "",
          item.authorName,
          item.authorUsername || "",
          item.groupName || "",
          ...item.cities,
          ...item.previewNames,
        ].join(" ")
      );
      if (!haystack.includes(queryNorm)) {
        return false;
      }
    }

    if (windowStart) {
      const createdAfterWindow = new Date(item.createdAt).getTime() >= windowStart.getTime();
      if (sort === "recent") {
        return createdAfterWindow;
      }
      // En Top y Tendencia sobre ventana acotada, exigir votos dentro del periodo o creación reciente
      return item.votesInRange > 0 || createdAfterWindow;
    }

    return true;
  });

  const sorted = [...filtered];
  if (sort === "recent") {
    sorted.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
        b.upvotesCount - a.upvotesCount
    );
    return sorted;
  }

  if (sort === "top") {
    sorted.sort((a, b) => {
      const primaryA = range === "all" ? a.upvotesCount : a.votesInRange;
      const primaryB = range === "all" ? b.upvotesCount : b.votesInRange;
      if (primaryB !== primaryA) return primaryB - primaryA;
      if (b.upvotesCount !== a.upvotesCount) return b.upvotesCount - a.upvotesCount;
      if (b.stopsCount !== a.stopsCount) return b.stopsCount - a.stopsCount;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return sorted;
  }

  // En tendencia
  sorted.sort((a, b) => {
    const scoreB = computeExploreTrendingScore(b, now);
    const scoreA = computeExploreTrendingScore(a, now);
    if (Math.abs(scoreB - scoreA) > 1e-6) return scoreB - scoreA;
    if (b.upvotesCount !== a.upvotesCount) return b.upvotesCount - a.upvotesCount;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return sorted;
}
