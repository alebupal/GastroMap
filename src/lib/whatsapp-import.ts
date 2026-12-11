import type { ImportPlacePayload } from "@/lib/actions/export-import";

export interface ParsedFreeformResult {
  linkTokens: string[];
  textItems: ImportPlacePayload[];
}

const URL_REGEX = /https?:\/\/[^\s<>"']+/gi;
const COORDS_REGEX = /-?\d{1,2}\.\d{3,8}\s*,\s*-?\d{1,3}\.\d{3,8}/g;
const WHATSAPP_PREFIX_REGEX = /^(?:\[\d{1,2}\/\d{1,2}(?:\/\d{2,4})?,?\s+\d{1,2}:\d{2}(?::\d{2})?\]\s+[^:]{1,40}:\s*|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?,?\s+\d{1,2}:\d{2}\s+-\s+[^:]{1,40}:\s*)/i;
const BULLET_PREFIX_REGEX = /^(?:[-*•▪︎▫︎→👉📍🍽️🍻🍕🍔🍣🌮]+\s*|\d{1,2}[.)-]\s+)/u;

function cleanPlaceCandidateLine(rawLine: string): ImportPlacePayload | null {
  let line = rawLine.trim();
  if (!line) return null;

  // Quitar prefijo de reenvío/chat de WhatsApp
  line = line.replace(WHATSAPP_PREFIX_REGEX, "").trim();
  if (!line) return null;

  // Ignorar líneas que solo eran URL o coordenadas ya extraídas antes de limpiar viñetas
  if (/^https?:\/\//i.test(line) || /^-?\d{1,2}\.\d{3,8}\s*,\s*-?\d{1,3}\.\d{3,8}$/.test(line)) {
    return null;
  }

  line = line.replace(BULLET_PREFIX_REGEX, "").trim();
  if (!line) return null;

  // Quitar URLs y coordenadas incrustadas en la línea si hubiera
  line = line.replace(URL_REGEX, "").replace(COORDS_REGEX, "").trim();
  if (line.length < 2 || line.length > 140) return null;

  // Separar nota breve tras ":" si no es una hora
  let notes: string | undefined;
  const colonIdx = line.indexOf(":");
  if (colonIdx > 1 && colonIdx < line.length - 2) {
    const before = line.slice(0, colonIdx).trim();
    const after = line.slice(colonIdx + 1).trim();
    if (before.length >= 2 && after.length >= 2 && !/^\d{2}$/.test(before)) {
      line = before;
      notes = after.slice(0, 240);
    }
  }

  // Extraer ciudad entre paréntesis al final: "Taberna X (Granada)"
  let city: string | undefined;
  const parenMatch = line.match(/^(.+?)\s*\(([^()]{2,40})\)\s*$/);
  if (parenMatch) {
    line = parenMatch[1].trim();
    city = parenMatch[2].trim();
  } else {
    // O separador "Nombre - Ciudad" / "Nombre — Ciudad"
    const dashMatch = line.match(/^(.+?)\s+[-–—]\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñü\s]{1,35})$/);
    if (dashMatch) {
      line = dashMatch[1].trim();
      city = dashMatch[2].trim();
    }
  }

  if (line.length < 2) return null;

  return {
    name: line.slice(0, 100),
    city: city ? city.slice(0, 60) : undefined,
    notes,
    priceRange: "€€",
  };
}

/**
 * Extrae URLs de mapas, coordenadas y nombres de locales desde texto libre pegado
 * (mensajes de WhatsApp, Telegram o notas).
 */
export function parseFreeformPlacesText(rawText: string): ParsedFreeformResult {
  const linkSet = new Set<string>();
  const urlMatches = rawText.match(URL_REGEX) || [];
  for (const u of urlMatches) {
    linkSet.add(u.replace(/[),.;!?]+$/, ""));
  }

  const coordMatches = rawText.match(COORDS_REGEX) || [];
  for (const c of coordMatches) {
    linkSet.add(c.replace(/\s+/g, ""));
  }

  const textItems: ImportPlacePayload[] = [];
  const seenNames = new Set<string>();

  for (const rawLine of rawText.split(/\r?\n/)) {
    if (textItems.length >= 30) break;
    const item = cleanPlaceCandidateLine(rawLine);
    if (!item) continue;
    const key = item.name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    textItems.push(item);
  }

  return {
    linkTokens: Array.from(linkSet).slice(0, 20),
    textItems,
  };
}
