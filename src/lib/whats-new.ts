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
  version: "0.9.4",
  summary: {
    es: "3 nuevas funciones de IA (itinerarios de 2–3 días en listas, etiquetas similares y comparativa lista para WhatsApp), buscador móvil al 100 % con Acciones rápidas, menús táctiles más amplios, acceso directo «Añadir sede» y apertura automática de PDF/imágenes en Android.",
    en: "3 new AI tools (2–3 day list itineraries, similar tag detection, and WhatsApp-ready comparison), full-width mobile search with Quick actions, larger touch menus, “Add branch” shortcut, and auto-opening PDF/image downloads on Android.",
  },
};
