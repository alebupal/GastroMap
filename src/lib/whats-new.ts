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
  version: "0.8.9",
  summary: {
    es: "Nuevo buscador combinado Photon + Nominatim con autocompletado desde «Nombre del sitio» y datos de horario/terraza (OSM), además de IA opcional multiproveedor (web y Android local) con control de gasto estimado.",
    en: "New merged Photon + Nominatim search with autocomplete right in “Place name” and hours/patio data (OSM), plus optional multi-provider AI (web & Android local) with estimated cost tracking.",
  },
};
