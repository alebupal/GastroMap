/**
 * Valida que una URL externa use únicamente esquemas seguros antes de pasarla a `<a href>`.
 * Ayuda a evitar inyección de `javascript:` o `data:` (y satisface análisis estático / CodeQL).
 */
export function safeExternalHref(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    if (
      proto === "https:" ||
      proto === "http:" ||
      proto === "geo:" ||
      proto === "waze:" ||
      proto === "maps:"
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Valida que una URL web sea estrictamente `https:` o `http:`.
 */
export function safeHttpHref(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
