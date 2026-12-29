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
  version: "0.9.5",
  summary: {
    es: "Nuevos sinónimos en etiquetas (ej. #cookie ↔ galleta, #cheesecake ↔ tarta de queso) con sugerencia automática de IA, y demos enriquecidas con sitios con varios comentarios, sedes extra y apuntes rápidos.",
    en: "New tag synonyms (e.g. #cookie ↔ biscuit, #cheesecake ↔ tarta de queso) with optional AI suggestions, plus richer demos with multi-comment spots, extra branches, and quick notes.",
  },
};
