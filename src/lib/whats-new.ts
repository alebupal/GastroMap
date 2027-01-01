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
  version: "0.9.13",
  summary: {
    es: "Mapa más fluido con rutas de listas, buscador en la Papelera y, en Android, copia de seguridad completa (listas, filtros y apuntes), multisede offline y apertura directa de archivos .gastromap.",
    en: "Smoother map with list routes, quick search in Trash, and on Android: full backup/restore (lists, filters & notes), offline multi-location support, and direct .gastromap file opening.",
  },
};
