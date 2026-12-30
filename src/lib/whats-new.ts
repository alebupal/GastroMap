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
  version: "0.9.10",
  summary: {
    es: "Nuevo menú Mis filtros con resumen en lenguaje natural y buscador, barra móvil rediseñada, sitios cerrados ordenados al final con botón de ojo, transición circular claro/oscuro y mejoras al compartir desde Google Maps en Android.",
    en: "New My filters menu with natural-language summaries and search, redesigned mobile filter bar, closed spots sorted last with an eye toggle, circular theme transition, and improved Google Maps sharing on Android.",
  },
};
