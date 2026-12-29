export interface OsmVenueExtras {
  openingHours?: string;
  outdoorSeating?: boolean;
  phone?: string;
  website?: string;
  wheelchair?: string;
}

const OVERPASS_TIMEOUT_MS = 4500;

/**
 * Consulta Overpass API (OpenStreetMap, sin API key) para enriquecer un local
 * ya ubicado con horario, terraza, teléfono o web si están mapeados en OSM.
 */
export async function fetchOsmVenueExtras(
  lat: number,
  lng: number
): Promise<OsmVenueExtras | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  const query = `[out:json][timeout:4];(node["amenity"~"^(restaurant|bar|cafe|pub|fast_food|bakery|ice_cream|biergarten)$"](around:45,${lat.toFixed(6)},${lng.toFixed(6)});way["amenity"~"^(restaurant|bar|cafe|pub|fast_food|bakery|ice_cream|biergarten)$"](around:45,${lat.toFixed(6)},${lng.toFixed(6)}););out tags 5;`;

  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      elements?: Array<{ tags?: Record<string, string> }>;
    };
    const elements = Array.isArray(data.elements) ? data.elements : [];
    const best = elements.find((el) => {
      const t = el.tags;
      return Boolean(
        t && (t.opening_hours || t.outdoor_seating || t.phone || t["contact:phone"] || t.website || t["contact:website"])
      );
    });
    if (!best?.tags) return null;
    const t = best.tags;
    const extras: OsmVenueExtras = {
      openingHours: t.opening_hours?.trim() || undefined,
      outdoorSeating:
        t.outdoor_seating === "yes" || t.outdoor_seating === "sidewalk"
          ? true
          : t.outdoor_seating === "no"
          ? false
          : undefined,
      phone: (t.phone || t["contact:phone"])?.trim() || undefined,
      website: (t.website || t["contact:website"])?.trim() || undefined,
      wheelchair: t.wheelchair?.trim() || undefined,
    };
    return Object.values(extras).some((v) => v !== undefined) ? extras : null;
  } catch {
    return null;
  }
}

export function formatOsmExtrasLines(extras: OsmVenueExtras, locale: "es" | "en" = "es"): string[] {
  const lines: string[] = [];
  if (extras.openingHours) {
    lines.push(locale === "en" ? `Hours (OSM): ${extras.openingHours}` : `Horario (OSM): ${extras.openingHours}`);
  }
  if (extras.outdoorSeating === true) {
    lines.push(locale === "en" ? "Outdoor seating: yes" : "Terraza: sí");
  }
  if (extras.phone) {
    lines.push(locale === "en" ? `Phone: ${extras.phone}` : `Tel.: ${extras.phone}`);
  }
  if (extras.website && /^https?:\/\//i.test(extras.website)) {
    lines.push(locale === "en" ? `Web: ${extras.website}` : `Web: ${extras.website}`);
  }
  if (extras.wheelchair === "yes") {
    lines.push(locale === "en" ? "Wheelchair accessible: yes" : "Acceso silla de ruedas: sí");
  }
  return lines;
}
