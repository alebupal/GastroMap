export interface PostVisitCandidate {
  id: string;
  name: string;
  city?: string | null;
  personalStatus?: string | null;
  rating?: number | null;
  isClosed?: boolean | null;
}

export interface PostVisitReminderSelection<T extends PostVisitCandidate> {
  target: T;
  remainingCount: number;
}

/**
 * Devuelve todos los IDs candidatos para el recordatorio post-visita.
 */
export function getPostVisitReminderIds<T extends PostVisitCandidate>(
  places: T[],
  dismissedIds: Set<string>
): string[] {
  return places
    .filter(
      (p) =>
        p.personalStatus === "visited" &&
        !p.isClosed &&
        (p.rating === null || p.rating === undefined || p.rating === 0) &&
        !dismissedIds.has(p.id)
    )
    .map((p) => p.id);
}

/**
 * Selecciona el establecimiento visitado sin valoración al que mostrar el recordatorio suave
 * post-visita, priorizando el marcado recientemente en la sesión actual.
 */
export function pickPostVisitReminderPlace<T extends PostVisitCandidate>(
  places: T[],
  dismissedIds: Set<string>,
  recentVisitedId: string | null = null
): PostVisitReminderSelection<T> | null {
  const candidates = places.filter(
    (p) =>
      p.personalStatus === "visited" &&
      !p.isClosed &&
      (p.rating === null || p.rating === undefined || p.rating === 0) &&
      !dismissedIds.has(p.id)
  );

  if (candidates.length === 0) return null;

  if (recentVisitedId) {
    const recent = candidates.find((p) => p.id === recentVisitedId);
    if (recent) {
      return { target: recent, remainingCount: candidates.length };
    }
  }

  return { target: candidates[0], remainingCount: candidates.length };
}
