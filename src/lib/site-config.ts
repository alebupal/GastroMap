/**
 * URL pública oficial global de GastroMap (landing y enlaces compartidos).
 * Si el dominio cambia en el futuro, basta con actualizar `NEXT_PUBLIC_LANDING_URL` o este valor.
 */
export const SITE_URL =
  (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_LANDING_URL) ||
  "https://gastromap.duckdns.org/";

/** Versión corta sin protocolo ni barra final para mostrar en imágenes, PDFs y pies de tarjeta. */
export const SITE_DISPLAY_URL = SITE_URL.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
