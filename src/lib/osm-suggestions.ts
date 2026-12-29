import type { GeocodingResult } from "./geocoding";

export interface GeoBias {
  lat: number;
  lng: number;
  city?: string;
}

const LAST_GEO_BIAS_KEY = "gastromap_last_geo_bias_v1";

export function readLastGeoBias(): GeoBias | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAST_GEO_BIAS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeoBias>;
    if (
      typeof parsed.lat === "number" &&
      typeof parsed.lng === "number" &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng)
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        city: typeof parsed.city === "string" ? parsed.city : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLastGeoBias(bias: GeoBias): void {
  if (typeof window === "undefined") return;
  if (!Number.isFinite(bias.lat) || !Number.isFinite(bias.lng)) return;
  try {
    window.localStorage.setItem(
      LAST_GEO_BIAS_KEY,
      JSON.stringify({
        lat: Number(bias.lat.toFixed(4)),
        lng: Number(bias.lng.toFixed(4)),
        city: bias.city?.trim() || undefined,
      })
    );
  } catch {
    /* Silencioso si localStorage no está disponible */
  }
}

export function buildGoogleMapsSearchUrl(result: GeocodingResult): string {
  const queryParts = [result.name, result.road, result.city].filter(
    (p): p is string => Boolean(p && p.trim())
  );
  if (queryParts.length > 0) {
    const q = Array.from(new Set(queryParts)).join(", ");
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${result.latitude.toFixed(6)},${result.longitude.toFixed(6)}`;
}

const CUISINE_TO_TAG: Record<string, string> = {
  italian: "italiana",
  pizza: "italiana",
  pasta: "italiana",
  burger: "hamburguesas",
  burgers: "hamburguesas",
  american: "hamburguesas",
  japanese: "japonesa",
  sushi: "japonesa",
  ramen: "japonesa",
  izakaya: "japonesa",
  steak_house: "carnes",
  steak: "carnes",
  barbecue: "carnes",
  bbq: "carnes",
  grill: "carnes",
  seafood: "pescados",
  fish: "pescados",
  spanish: "tradicional",
  tapas: "tapas",
  regional: "tradicional",
  mexican: "mexicana",
  tacos: "mexicana",
  paella: "arroces",
  rice: "arroces",
  cake: "postres",
  dessert: "postres",
  ice_cream: "postres",
  pastry: "postres",
  vegan: "veggie",
  vegetarian: "veggie",
  wine: "vinos",
  coffee_shop: "cafeteria",
  coffee: "cafeteria",
  chinese: "china",
  asian: "asiatica",
  thai: "asiatica",
  indian: "india",
  korean: "coreana",
  peruvian: "peruana",
  mediterranean: "mediterranea",
  greek: "mediterranea",
  lebanese: "mediterranea",
  kebab: "kebab",
  breakfast: "desayuno",
  brunch: "brunch",
};

const AMENITY_TO_TAGS: Record<string, string[]> = {
  bar: ["bar"],
  pub: ["cerveza"],
  biergarten: ["cerveza"],
  cafe: ["cafeteria"],
  bakery: ["postres"],
  confectionery: ["postres"],
  pastry: ["postres"],
  ice_cream: ["postres"],
  fast_food: ["rapida"],
};

export function suggestTagsFromOsm(
  result: GeocodingResult,
  availableTags: string[] = []
): string[] {
  const candidates = new Set<string>();
  const amenity = result.extratags?.amenity?.toLowerCase().trim();
  const cuisineRaw = result.extratags?.cuisine?.toLowerCase().trim();

  if (amenity && AMENITY_TO_TAGS[amenity]) {
    for (const tag of AMENITY_TO_TAGS[amenity]) {
      candidates.add(tag);
    }
  }
  if (cuisineRaw) {
    for (const part of cuisineRaw.split(/[;,]/)) {
      const key = part.trim();
      if (CUISINE_TO_TAG[key]) {
        candidates.add(CUISINE_TO_TAG[key]);
      } else if (key.length >= 3 && key.length <= 20) {
        candidates.add(key.replaceAll("_", " "));
      }
    }
  }

  // Si ya hay tags similares en availableTags, priorizar la grafía existente
  const availableLower = new Map(availableTags.map((t) => [t.toLowerCase(), t]));
  const finalTags: string[] = [];
  for (const cand of candidates) {
    finalTags.push(availableLower.get(cand.toLowerCase()) || cand);
    if (finalTags.length >= 3) break;
  }
  return finalTags;
}

export function suggestOccasionIdsFromOsm(
  result: GeocodingResult,
  availableOccasions: Array<{ id: string; name: string }>
): string[] {
  const amenity = result.extratags?.amenity?.toLowerCase().trim() ?? "";
  if (!amenity || availableOccasions.length === 0) return [];

  const keywords: string[] = [];
  if (amenity === "cafe" || amenity === "bakery" || amenity === "pastry" || amenity === "confectionery") {
    keywords.push("desayuno", "merienda", "café", "cafe", "brunch", "dulce");
  } else if (amenity === "bar" || amenity === "pub" || amenity === "biergarten") {
    keywords.push("tapeo", "tapas", "copa", "caña", "cerveza", "tardeo");
  } else if (amenity === "ice_cream") {
    keywords.push("postre", "merienda", "dulce");
  } else if (amenity === "restaurant" || amenity === "fast_food" || amenity === "food_court") {
    keywords.push("comer", "cenar", "comida", "cena");
  }

  if (keywords.length === 0) return [];
  const matched: string[] = [];
  for (const occ of availableOccasions) {
    const low = occ.name.toLowerCase();
    if (keywords.some((kw) => low.includes(kw))) {
      matched.push(occ.id);
      if (matched.length >= 2) break;
    }
  }
  return matched;
}
