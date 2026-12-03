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
    `gastromap-${start.getTime()}-${Math.random().toString(36).slice(2, 8)}@gastromap.app`;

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
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = safeName.endsWith(".ics") ? safeName : `${safeName}.ics`;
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
