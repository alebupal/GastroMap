export interface ParsedQuickNote {
  title: string;
  notes: string;
}

/**
 * Separa un apunte rápido en un nombre probable del establecimiento y la nota completa.
 * Ejemplo:
 *   "La Taberna del Puerto (recomendado por Ana, probar el pulpo)"
 *   -> { title: "La Taberna del Puerto", notes: "La Taberna del Puerto (recomendado por Ana, probar el pulpo)" }
 */
export function parseQuickNoteForForm(rawText: string): ParsedQuickNote {
  const full = rawText.trim();
  if (!full) return { title: "", notes: "" };

  const splitMatch = full.match(/^(.+?)(?:\s*[\(,;\n—]|\s+-\s+)/);
  const candidate = (splitMatch ? splitMatch[1] : full).trim();
  const title = (candidate.length >= 2 ? candidate : full).slice(0, 80).trim();

  return { title, notes: full };
}

export interface RelativeQuickNoteDate {
  kind: "today" | "yesterday" | "days";
  days?: number;
}

export function getRelativeQuickNoteDate(
  isoDate: string,
  nowMs: number = Date.now()
): RelativeQuickNoteDate {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return { kind: "today" };
  const diffDays = Math.floor(Math.max(0, nowMs - ts) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return { kind: "today" };
  if (diffDays === 1) return { kind: "yesterday" };
  return { kind: "days", days: diffDays };
}
