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
  version: "0.9.15",
  summary: {
    es: "QR en todas las invitaciones, control de qué usuario canjea cada enlace, platos estrella en guías públicas, ruta en Google Maps en el visor web, botón «Vaciar papelera» y nuevos diálogos de confirmación integrados.",
    en: "QR codes on all invites, tracking of who redeems each link, top dishes on public guides, Google Maps route button in the web viewer, “Empty trash” action, and built-in confirmation dialogs.",
  },
};
