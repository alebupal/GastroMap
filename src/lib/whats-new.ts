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
  version: "0.8.6",
  summary: {
    es: "Nuevo «Apunte rápido» (bandeja Por completar): guarda recomendaciones en segundos y complétalas luego con calma. Además, los enlaces externos en Android ahora se abren en Chrome.",
    en: "New “Quick note” inbox (To complete): jot down recommendations in seconds and finish adding them later. External links in Android now open in Chrome.",
  },
};
