import { normalizeSearchText } from "@/lib/search";

export interface OccasionOptionLike {
  id: string;
  name: string;
}

export interface GroupGemCandidate {
  personalStatus?: string | null;
  rating?: number | null;
  isClosed?: boolean | null;
  highRatedUserIds?: string[];
}

const TIME_BUCKET_KEYWORDS: Array<{
  minHour: number;
  maxHour: number;
  keywords: string[];
}> = [
  { minHour: 6, maxHour: 11, keywords: ["desayun", "cafe", "cafeter", "brunch", "meriend"] },
  { minHour: 12, maxHour: 13, keywords: ["tape", "aperit", "cañ", "canas", "comer", "almuerz"] },
  { minHour: 14, maxHour: 16, keywords: ["comer", "almuerz", "tape", "menu"] },
  { minHour: 17, maxHour: 19, keywords: ["cafe", "meriend", "tape", "copas", "tarde"] },
  { minHour: 20, maxHour: 23, keywords: ["cen", "tape", "cita", "comer", "copas"] },
  { minHour: 0, maxHour: 5, keywords: ["copas", "noct", "bar", "tape"] },
];

/**
 * Selecciona los IDs de ocasiones del catálogo acordes a la hora local del usuario.
 */
export function getTimeBasedOccasionIds(
  hour: number,
  occasionsList: OccasionOptionLike[]
): string[] {
  const normalizedHour = ((Math.floor(hour) % 24) + 24) % 24;
  const bucket =
    TIME_BUCKET_KEYWORDS.find(
      (b) => normalizedHour >= b.minHour && normalizedHour <= b.maxHour
    ) || TIME_BUCKET_KEYWORDS[2];

  const matched = new Set<string>();
  for (const occ of occasionsList) {
    const haystack = normalizeSearchText(`${occ.id} ${occ.name}`);
    if (bucket.keywords.some((kw) => haystack.includes(normalizeSearchText(kw)))) {
      matched.add(occ.id);
    }
  }
  return Array.from(matched);
}

/**
 * Cuenta cuántos establecimientos no visitados ni puntuados por el usuario tienen
 * valoración alta (8+) por algún otro miembro del grupo.
 */
export function countGroupGems(
  places: GroupGemCandidate[],
  currentUserId: string
): number {
  let count = 0;
  for (const p of places) {
    if (p.isClosed) continue;
    const iVisited = p.personalStatus === "visited" || (p.rating !== null && (p.rating ?? 0) > 0);
    if (iVisited) continue;
    if ((p.highRatedUserIds || []).some((uid) => uid !== currentUserId)) {
      count += 1;
    }
  }
  return count;
}
