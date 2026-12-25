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
  version: "0.8.3",
  summary: {
    es: "Vista principal más limpia: descubre Azar, Encuestas y Comparar en el menú ⋯, despliega los filtros avanzados con «+ Filtros» y disfruta del nuevo onboarding en Modo Local.",
    en: "Cleaner main view: find Random pick, Polls, and Compare inside the ⋯ menu, expand advanced filters via «+ Filters», and try the new Local Mode onboarding.",
  },
};
