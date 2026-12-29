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
  version: "0.9.1",
  summary: {
    es: "En Android (Modo Local): corrección al conectar con tu servidor propio, Salud de datos y Papelera, Importar JSON, Google Places API (New) opcional con control de cuota/caché y nuevo selector visual de iconos en Categorías.",
    en: "Android Local Mode: fixed self-hosted server loading inside the app, Data Health & Trash, JSON import, optional Google Places API (New) with quota/cache tracking, and a visual icon picker for Categories.",
  },
};
