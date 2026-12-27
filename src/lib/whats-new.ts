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
  version: "0.8.5",
  summary: {
    es: "Listas mucho más intuitivas (se abren solas al crearlas, con 3 botones claros: Ver/editar, Compartir y ⋯), guía pública rediseñada, botón Comentarios siempre visible y cabecera móvil más compacta.",
    en: "Much easier lists (auto-open on creation with 3 clear buttons: View/edit, Share, and ⋯), cleaner public guide header, Comments button always visible, and a tighter mobile header.",
  },
};
