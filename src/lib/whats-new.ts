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
  version: "0.9.7",
  summary: {
    es: "Nueva auditoría de fichas con IA (precio, descripción, etiquetas/ocasiones, platos destacados, ubicación y detección de cierres) con búsqueda web opcional en Gemini o SearXNG, y detección separada de etiquetas duplicadas y sinónimos con selección por casillas.",
    en: "New AI place audit (price, description, tags/occasions, standout dishes, location, and closure checks) with optional Gemini or SearXNG web search, plus split duplicate vs. synonym tag detection with checkboxes.",
  },
};
