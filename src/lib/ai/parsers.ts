export interface ParsedQuickNoteAiSuggestion {
  title: string;
  city: string | null;
  priceLevel: 1 | 2 | 3 | 4 | null;
  tags: string[];
  notes: string;
}

export interface NaturalFilterAiResult {
  query: string;
  city: string | null;
  neighborhood?: string | null;
  nearMe?: boolean;
  priceLevels: Array<1 | 2 | 3 | 4>;
  tags: string[];
  minRating: number | null;
  experience: "all" | "untried" | "visited_by_me" | "favorite" | "pending";
}

export interface AiTagsDishesSuggestion {
  tags: string[];
  dishes: string[];
}

export interface AiEnrichedPlaceDraft {
  title: string | null;
  priceRange: "€" | "€€" | "€€€" | "€€€€" | null;
  tags: string[];
  removeTags?: string[];
  occasionIds: string[];
  dishes: string[];
  summaryNote: string | null;
  address?: string | null;
  city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  possibleClosed?: {
    isClosed: boolean;
    reason: string | null;
  } | null;
  sources?: Array<{ title: string; url: string }>;
}

export interface AiImportedPlaceItem {
  title: string;
  city: string | null;
  notes: string;
  dishes: string[];
}

export interface AiItineraryDayPlan {
  placeId: string;
  dayLabel: string;
  stopNote: string;
}

export interface AiCommentsSummary {
  summary: string;
  highlights: string[];
  dishesToTry: string[];
}

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
      const parsed = JSON.parse(cleaned.slice(start, end + 1));
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
}

export function sanitizeStringArray(raw: unknown, max: number, stripHash = false): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => (stripHash ? item.replace(/^#/, "").trim().toLowerCase() : item.trim()))
    .filter(Boolean)
    .slice(0, max);
}

export function sanitizePriceLevels(raw: unknown): Array<1 | 2 | 3 | 4> {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<1 | 2 | 3 | 4>();
  for (const item of raw) {
    const n = Number(item);
    if (n === 1 || n === 2 || n === 3 || n === 4) valid.add(n);
  }
  return Array.from(valid);
}
