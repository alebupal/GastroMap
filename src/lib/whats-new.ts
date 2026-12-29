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
  version: "0.8.8",
  summary: {
    es: "Nuevo menú «¿Dónde vamos?» para decidir al instante (Asistente, Al azar, Encuestas y Para ti), y mejoras en «Por completar» con buscador, pegado múltiple y aviso de apuntes antiguos.",
    en: "New “Where to go?” menu for faster decisions (Assistant, Random, Polls & For you), plus “To complete” upgrades with search, bulk paste and aging badges.",
  },
};
