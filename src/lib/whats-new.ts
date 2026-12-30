import type { Locale } from "@/lib/i18n/config";

export interface ReleaseHighlight {
  /** Versión exacta (sin "v") para la que aplica este aviso. Si no coincide con APP_VERSION, el banner no se muestra. */
  version: string;
  /** Resumen breve (1-2 líneas) pensado para el usuario final, nunca detalles técnicos internos. */
  summary: Record<Locale, string>;
}

/**
 * Aviso discreto de «Novedades» tras actualizar (Opción A).
 *
 * Regla de mantenimiento:
 * - Actualizar `version` y `summary` únicamente cuando la nueva versión aporte novedades visibles para el usuario.
 * - Si una versión solo incluye correcciones internas, mantenimiento o ajustes técnicos, NO modificar este objeto.
 */
export const LATEST_RELEASE_HIGHLIGHT: ReleaseHighlight = {
  version: "0.9.9",
  summary: {
    es: "Al añadir sitios por enlace la IA ahora usa la ciudad y la búsqueda web configurada (Gemini o SearXNG), redacta descripciones más completas, evita inventar etiquetas genéricas y mejora las búsquedas en SearXNG.",
    en: "Adding places by link now passes city and configured web search (Gemini or SearXNG) to AI, writes richer descriptions, avoids guessing generic tags, and improves SearXNG search accuracy.",
  },
};
