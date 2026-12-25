export interface CalendarEventInput {
  title: string;
  startDate: Date;
  durationMinutes?: number;
  location?: string | null;
  description?: string | null;
  url?: string | null;
  uid?: string;
}

/**
 * Escapa texto según RFC 5545 para campos SUMMARY, LOCATION y DESCRIPTION.
 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * Formatea una fecha en formato UTC compacto RFC 5545 (YYYYMMDDTHHMMSSZ).
 */
export function formatIcsUtcDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Genera un sufijo hexadecimal aleatorio mediante `crypto.getRandomValues`
 * para mantener este módulo autocontenido (importado directamente por tests Node ESM).
 */
function generateSecureUidSuffix(byteLength = 6): string {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== "function") {
    throw new Error("Crypto getRandomValues is not available in this environment");
  }
  const bytes = new Uint8Array(Math.max(1, Math.floor(byteLength)));
  cryptoApi.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Genera el contenido de un archivo .ics estándar (RFC 5545) compatible con
 * Apple Calendar, Google Calendar y Outlook.
 */
export function generatePlaceIcsEvent(input: CalendarEventInput): string {
  const durationMinutes =
    typeof input.durationMinutes === "number" && input.durationMinutes > 0
      ? Math.round(input.durationMinutes)
      : 120;
  const start = new Date(input.startDate.getTime());
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  const now = new Date();
  const uid =
    input.uid ||
    `gastromap-${start.getTime()}-${generateSecureUidSuffix(6)}@gastromap.app`;

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GastroMap//Plan//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${formatIcsUtcDate(now)}`,
    `DTSTART:${formatIcsUtcDate(start)}`,
    `DTEND:${formatIcsUtcDate(end)}`,
    `SUMMARY:${escapeIcsText(input.title.trim() || "Plan GastroMap")}`,
  ];

  const location = (input.location || "").trim();
  if (location) {
    lines.push(`LOCATION:${escapeIcsText(location)}`);
  }

  const descParts: string[] = [];
  if (input.description?.trim()) {
    descParts.push(input.description.trim());
  }
  if (input.url?.trim()) {
    descParts.push(`Google Maps: ${input.url.trim()}`);
  }
  if (descParts.length > 0) {
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join("\n\n"))}`);
  }

  if (input.url?.trim()) {
    lines.push(`URL:${input.url.trim()}`);
  }

  lines.push("END:VEVENT", "END:VCALENDAR", "");
  return lines.join("\r\n");
}

/**
 * Dispara en el navegador la descarga directa de un archivo `.ics`.
 */
export function downloadIcsFile(filename: string, icsContent: string): void {
  if (typeof document === "undefined") return;
  const safeName = filename
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "") || "plan-gastromap";
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const finalName = safeName.endsWith(".ics") ? safeName : `${safeName}.ics`;
  const bridge = (
    window as unknown as {
      GastroMapFiles?: { saveFile?: (base64: string, filename: string, mimeType: string) => boolean };
    }
  ).GastroMapFiles;
  if (bridge?.saveFile) {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      bridge.saveFile?.(idx >= 0 ? result.slice(idx + 1) : result, finalName, "text/calendar");
    };
    reader.readAsDataURL(blob);
    return;
  }
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = finalName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

/**
 * Construye una cadena de ubicación legible para el evento del calendario.
 */
export function buildPlaceCalendarLocation(place: {
  name: string;
  address?: string | null;
  city?: string | null;
}): string {
  const parts = [place.name, place.address, place.city]
    .map((p) => (p || "").trim())
    .filter(Boolean);
  return Array.from(new Set(parts)).join(", ");
}

export interface TripCalendarItem {
  name: string;
  dayLabel?: string | null;
  note?: string | null;
  address?: string | null;
  city?: string | null;
  googleMapsUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  notes?: string | null;
}

function resolvePlaceMapsUrlForIcs(item: TripCalendarItem): string | null {
  const cleanUrl = (item.googleMapsUrl || "").trim();
  if (/^https?:\/\//i.test(cleanUrl)) return cleanUrl;
  if (
    typeof item.latitude === "number" &&
    typeof item.longitude === "number" &&
    Number.isFinite(item.latitude) &&
    Number.isFinite(item.longitude)
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}`;
  }
  return null;
}

/**
 * Genera un único archivo `.ics` (RFC 5545) con todas las paradas de un viaje agrupadas por día.
 */
export function generateTripIcsCalendar(input: {
  tripName: string;
  startDate: Date;
  items: ReadonlyArray<TripCalendarItem>;
}): string {
  const now = new Date();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GastroMap//Trip//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(input.tripName.trim() || "Viaje GastroMap")}`,
  ];

  // Agrupar respetando el orden de aparición de las jornadas (sin día va al final si hay mezcla)
  const dayBuckets = new Map<string, TripCalendarItem[]>();
  const orderedKeys: string[] = [];
  let hasUnassigned = false;

  for (const item of input.items) {
    const lbl = (item.dayLabel || "").trim();
    if (!lbl) {
      hasUnassigned = true;
      const existing = dayBuckets.get("") || [];
      existing.push(item);
      dayBuckets.set("", existing);
      continue;
    }
    if (!dayBuckets.has(lbl)) {
      orderedKeys.push(lbl);
      dayBuckets.set(lbl, []);
    }
    dayBuckets.get(lbl)!.push(item);
  }
  if (hasUnassigned) {
    orderedKeys.push("");
  }

  const stamp = formatIcsUtcDate(now);
  let eventSeq = 0;

  orderedKeys.forEach((dayKey, dayIdx) => {
    const dayItems = dayBuckets.get(dayKey) || [];
    const dayDate = new Date(input.startDate);
    dayDate.setDate(dayDate.getDate() + dayIdx);

    dayItems.forEach((item, stopIdx) => {
      eventSeq++;
      const startHourFloat = (dayItems.length <= 2 ? 13.5 : 11.0) + stopIdx * 2.5;
      const cappedHourFloat = Math.min(22.0, startHourFloat);
      const hour = Math.floor(cappedHourFloat);
      const minute = Math.round((cappedHourFloat - hour) * 60);

      const start = new Date(
        dayDate.getFullYear(),
        dayDate.getMonth(),
        dayDate.getDate(),
        hour,
        minute,
        0
      );
      const end = new Date(start.getTime() + 90 * 60_000);
      const mapsUrl = resolvePlaceMapsUrlForIcs(item);
      const location = buildPlaceCalendarLocation(item);
      const summary = dayKey ? `[${dayKey}] ${item.name}` : item.name;

      const descParts: string[] = [];
      if (item.note?.trim()) descParts.push(`📌 ${item.note.trim()}`);
      if (item.notes?.trim()) descParts.push(item.notes.trim());
      if (mapsUrl) descParts.push(`Google Maps: ${mapsUrl}`);

      lines.push(
        "BEGIN:VEVENT",
        `UID:gastromap-trip-${start.getTime()}-${eventSeq}@gastromap.app`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${formatIcsUtcDate(start)}`,
        `DTEND:${formatIcsUtcDate(end)}`,
        `SUMMARY:${escapeIcsText(summary)}`
      );
      if (location) {
        lines.push(`LOCATION:${escapeIcsText(location)}`);
      }
      if (descParts.length > 0) {
        lines.push(`DESCRIPTION:${escapeIcsText(descParts.join("\n\n"))}`);
      }
      if (mapsUrl) {
        lines.push(`URL:${mapsUrl}`);
      }
      lines.push("END:VEVENT");
    });
  });

  lines.push("END:VCALENDAR", "");
  return lines.join("\r\n");
}
