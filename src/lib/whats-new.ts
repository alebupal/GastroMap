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
  version: "0.9.2",
  summary: {
    es: "Nuevo filtro por comentarios mínimos, «Para ahora» activable/desactivable, guía «Cómo funciona» renovada (con pestaña IA), búsqueda IA con «cerca de mí» y barrios, y cierre tipo persiana en todos los menús móviles.",
    en: "New minimum comments filter, toggleable “For now” preset, updated “How it works” guide (with AI tab), AI “near me” & neighborhood detection, and smooth drag-to-close across all mobile menus.",
  },
};
