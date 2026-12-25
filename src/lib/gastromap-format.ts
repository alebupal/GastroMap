import { z } from "zod";

export const GASTROMAP_FORMAT_ID = "gastromap";
export const GASTROMAP_FORMAT_VERSION = 1;
export const DEFAULT_VIEWER_BASE_URL = "https://gastromap.duckdns.org/view";
export const MAX_HASH_PAYLOAD_CHARS = 12_000;

const optionalTrimmedString = (maxLen: number) =>
  z.string().trim().max(maxLen).optional();

export const gastromapSafeUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((val) => {
    try {
      const u = new URL(val);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }, "Only http/https URLs are allowed");

export const gastromapPlaceSchema = z.object({
  name: z.string().trim().min(1).max(200),
  city: optionalTrimmedString(160),
  address: optionalTrimmedString(300),
  priceRange: optionalTrimmedString(24),
  note: optionalTrimmedString(600),
  dayLabel: optionalTrimmedString(80),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
  googleMapsUrl: gastromapSafeUrlSchema.nullable().optional(),
  occasions: z.array(z.string().trim().min(1).max(80)).max(24).optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(24).optional(),
  dishes: z.array(z.string().trim().min(1).max(120)).max(24).optional(),
});

export const gastromapFileSchema = z.object({
  format: z.literal(GASTROMAP_FORMAT_ID).default(GASTROMAP_FORMAT_ID),
  version: z.literal(GASTROMAP_FORMAT_VERSION).default(GASTROMAP_FORMAT_VERSION),
  title: z.string().trim().min(1).max(200),
  description: optionalTrimmedString(1000),
  author: optionalTrimmedString(120),
  updatedAt: optionalTrimmedString(64),
  places: z.array(gastromapPlaceSchema).max(500),
});

export type GastromapPlace = z.infer<typeof gastromapPlaceSchema>;
export type GastromapListFile = z.infer<typeof gastromapFileSchema>;

export interface GastromapPlaceInput {
  name: string;
  city?: string | null;
  address?: string | null;
  priceRange?: string | null;
  note?: string | null;
  dayLabel?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string | null;
  occasions?: string[] | null;
  tags?: string[] | null;
  dishes?: string[] | null;
}

export interface GastromapListInput {
  title: string;
  description?: string | null;
  author?: string | null;
  updatedAt?: Date | string | null;
  places: GastromapPlaceInput[];
}

function cleanHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function cleanCoords(
  lat: number | null | undefined,
  lng: number | null | undefined
): { latitude?: number; longitude?: number } {
  if (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  ) {
    return {
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
    };
  }
  return {};
}

/**
 * Construye un objeto estándar `.gastromap` (compatible con landing/view.html,
 * app local Android e importación en instancias Docker).
 */
export function buildGastromapList(input: GastromapListInput): GastromapListFile {
  const isoDate =
    input.updatedAt instanceof Date
      ? input.updatedAt.toISOString()
      : typeof input.updatedAt === "string" && input.updatedAt.trim()
        ? input.updatedAt.trim()
        : new Date().toISOString();

  const places: GastromapPlace[] = input.places
    .map((p): GastromapPlace | null => {
      const name = String(p.name || "").trim();
      if (!name) return null;
      const coords = cleanCoords(p.latitude, p.longitude);
      const safeUrl = cleanHttpUrl(p.googleMapsUrl);
      const occasions = (p.occasions ?? [])
        .map((o) => String(o).trim())
        .filter(Boolean)
        .slice(0, 24);
      const tags = (p.tags ?? [])
        .map((t) => String(t).trim())
        .filter(Boolean)
        .slice(0, 24);
      const dishes = (p.dishes ?? [])
        .map((d) => String(d).trim())
        .filter(Boolean)
        .slice(0, 24);

      const entry: GastromapPlace = {
        name: name.slice(0, 200),
      };
      if (p.city?.trim()) entry.city = p.city.trim().slice(0, 160);
      if (p.address?.trim()) entry.address = p.address.trim().slice(0, 300);
      if (p.priceRange?.trim()) entry.priceRange = p.priceRange.trim().slice(0, 24);
      if (p.note?.trim()) entry.note = p.note.trim().slice(0, 600);
      if (p.dayLabel?.trim()) entry.dayLabel = p.dayLabel.trim().slice(0, 80);
      if (coords.latitude != null && coords.longitude != null) {
        entry.latitude = coords.latitude;
        entry.longitude = coords.longitude;
      }
      if (safeUrl) entry.googleMapsUrl = safeUrl;
      if (occasions.length > 0) entry.occasions = occasions;
      if (tags.length > 0) entry.tags = tags;
      if (dishes.length > 0) entry.dishes = dishes;
      return entry;
    })
    .filter((p): p is GastromapPlace => p !== null)
    .slice(0, 500);

  const rawPayload: Record<string, unknown> = {
    format: GASTROMAP_FORMAT_ID,
    version: GASTROMAP_FORMAT_VERSION,
    title: input.title.trim().slice(0, 200) || "GastroMap",
    updatedAt: isoDate,
    places,
  };
  if (input.description?.trim()) {
    rawPayload.description = input.description.trim().slice(0, 1000);
  }
  if (input.author?.trim()) {
    rawPayload.author = input.author.trim().slice(0, 120);
  }

  return gastromapFileSchema.parse(rawPayload);
}

/**
 * Valida y normaliza un objeto JSON o cadena de texto en formato `.gastromap`.
 */
export function parseGastromapList(raw: unknown): GastromapListFile | null {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const result = gastromapFileSchema.safeParse(parsed);
  return result.success ? result.data : null;
}

export function serializeGastromapFile(list: GastromapListFile): string {
  return JSON.stringify(list, null, 2);
}

export function sanitizeGastromapFilename(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return `${slug || "gastromap-list"}.gastromap`;
}

/**
 * Descarga un archivo `.gastromap` (JSON estándar) directamente en el navegador.
 */
export function downloadGastromapFile(input: GastromapListInput): GastromapListFile {
  const doc = buildGastromapList(input);
  if (typeof document !== "undefined" && typeof URL !== "undefined") {
    const finalName = sanitizeGastromapFilename(doc.title);
    const blob = new Blob([serializeGastromapFile(doc)], {
      type: "application/json;charset=utf-8",
    });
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
        bridge.saveFile?.(idx >= 0 ? result.slice(idx + 1) : result, finalName, "application/json");
      };
      reader.readAsDataURL(blob);
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = finalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
  return doc;
}

/* ---------------------------------------------------------------------------
 * LZString URI-safe autónomo (compatible bit a bit con landing/view.js y
 * lz-string compressToEncodedURIComponent / decompressFromEncodedURIComponent).
 * ------------------------------------------------------------------------- */
const KEY_STR_URI_SAFE =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-$";

const BASE_REVERSE_DIC: Record<string, number> = {};
for (let i = 0; i < KEY_STR_URI_SAFE.length; i++) {
  BASE_REVERSE_DIC[KEY_STR_URI_SAFE.charAt(i)] = i;
}

function lzCompress(
  uncompressed: string,
  bitsPerChar: number,
  getCharFromInt: (n: number) => string
): string {
  if (!uncompressed) return "";
  const contextDictionary: Record<string, number> = {};
  const contextDictionaryToCreate: Record<string, boolean> = {};
  let contextC = "";
  let contextWc = "";
  let contextW = "";
  let contextEnlargeIn = 2;
  let contextDictSize = 3;
  let contextNumBits = 2;
  const contextData: string[] = [];
  let contextDataVal = 0;
  let contextDataPosition = 0;

  const pushBits = (val: number, count: number) => {
    let v = val;
    for (let i = 0; i < count; i++) {
      contextDataVal = (contextDataVal << 1) | (v & 1);
      if (contextDataPosition === bitsPerChar - 1) {
        contextDataPosition = 0;
        contextData.push(getCharFromInt(contextDataVal));
        contextDataVal = 0;
      } else {
        contextDataPosition++;
      }
      v >>= 1;
    }
  };

  const pushZeroBits = (count: number) => {
    for (let i = 0; i < count; i++) {
      contextDataVal <<= 1;
      if (contextDataPosition === bitsPerChar - 1) {
        contextDataPosition = 0;
        contextData.push(getCharFromInt(contextDataVal));
        contextDataVal = 0;
      } else {
        contextDataPosition++;
      }
    }
  };

  const flushWord = () => {
    if (Object.prototype.hasOwnProperty.call(contextDictionaryToCreate, contextW)) {
      const code = contextW.charCodeAt(0);
      if (code < 256) {
        pushZeroBits(contextNumBits);
        pushBits(code, 8);
      } else {
        pushBits(1, 1);
        pushZeroBits(contextNumBits - 1);
        pushBits(code, 16);
      }
      contextEnlargeIn--;
      if (contextEnlargeIn === 0) {
        contextEnlargeIn = Math.pow(2, contextNumBits);
        contextNumBits++;
      }
      delete contextDictionaryToCreate[contextW];
    } else {
      pushBits(contextDictionary[contextW], contextNumBits);
    }
    contextEnlargeIn--;
    if (contextEnlargeIn === 0) {
      contextEnlargeIn = Math.pow(2, contextNumBits);
      contextNumBits++;
    }
  };

  for (let ii = 0; ii < uncompressed.length; ii++) {
    contextC = uncompressed.charAt(ii);
    if (!Object.prototype.hasOwnProperty.call(contextDictionary, contextC)) {
      contextDictionary[contextC] = contextDictSize++;
      contextDictionaryToCreate[contextC] = true;
    }
    contextWc = contextW + contextC;
    if (Object.prototype.hasOwnProperty.call(contextDictionary, contextWc)) {
      contextW = contextWc;
    } else {
      flushWord();
      contextDictionary[contextWc] = contextDictSize++;
      contextW = String(contextC);
    }
  }

  if (contextW !== "") {
    flushWord();
  }

  // Marca de fin (2)
  pushBits(2, contextNumBits);

  while (true) {
    contextDataVal <<= 1;
    if (contextDataPosition === bitsPerChar - 1) {
      contextData.push(getCharFromInt(contextDataVal));
      break;
    }
    contextDataPosition++;
  }
  return contextData.join("");
}

function lzDecompress(
  length: number,
  resetValue: number,
  getNextValue: (index: number) => number
): string | null {
  const dictionary: string[] = [];
  let enlargeIn = 4;
  let dictSize = 4;
  let numBits = 3;
  let entry = "";
  const result: string[] = [];
  const data = { val: getNextValue(0), position: resetValue, index: 1 };

  const readBits = (maxpower: number): number => {
    let bits = 0;
    let power = 1;
    while (power !== maxpower) {
      const resb = data.val & data.position;
      data.position >>= 1;
      if (data.position === 0) {
        data.position = resetValue;
        data.val = getNextValue(data.index++);
      }
      bits |= (resb > 0 ? 1 : 0) * power;
      power <<= 1;
    }
    return bits;
  };

  for (let i = 0; i < 3; i++) {
    dictionary[i] = String(i);
  }

  const next = readBits(Math.pow(2, 2));
  let c: string;
  switch (next) {
    case 0:
      c = String.fromCharCode(readBits(Math.pow(2, 8)));
      break;
    case 1:
      c = String.fromCharCode(readBits(Math.pow(2, 16)));
      break;
    case 2:
      return "";
    default:
      return null;
  }

  dictionary[3] = c;
  let w = c;
  result.push(c);

  while (true) {
    if (data.index > length) return "";
    const code = readBits(Math.pow(2, numBits));
    let cc: string;
    if (code === 0) {
      dictionary[dictSize++] = String.fromCharCode(readBits(Math.pow(2, 8)));
      cc = String(dictSize - 1);
      enlargeIn--;
    } else if (code === 1) {
      dictionary[dictSize++] = String.fromCharCode(readBits(Math.pow(2, 16)));
      cc = String(dictSize - 1);
      enlargeIn--;
    } else if (code === 2) {
      return result.join("");
    } else {
      cc = String(code);
    }

    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }

    const idx = Number(cc);
    if (dictionary[idx] !== undefined) {
      entry = dictionary[idx];
    } else if (idx === dictSize) {
      entry = w + w.charAt(0);
    } else {
      return null;
    }

    result.push(entry);
    dictionary[dictSize++] = w + entry.charAt(0);
    enlargeIn--;
    w = entry;

    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }
  }
}

export function encodeGastromapHash(list: GastromapListFile): string {
  const compact = JSON.stringify(list);
  return lzCompress(compact, 6, (a) => KEY_STR_URI_SAFE.charAt(a));
}

export function decodeGastromapHash(hash: string): GastromapListFile | null {
  const cleaned = hash.replace(/^#/, "").trim().replace(/ /g, "+");
  if (!cleaned) return null;
  const decompressed = lzDecompress(cleaned.length, 32, (idx) => {
    const ch = cleaned.charAt(idx);
    return BASE_REVERSE_DIC[ch] ?? 0;
  });
  if (!decompressed) return null;
  return parseGastromapList(decompressed);
}

/**
 * Genera el enlace completo para `landing/view.html#<hash>` sin depender de servidor.
 */
export function buildGastromapViewUrl(
  input: GastromapListInput,
  viewerBaseUrl: string = DEFAULT_VIEWER_BASE_URL
): { url: string; hash: string; tooLong: boolean } {
  const doc = buildGastromapList(input);
  const hash = encodeGastromapHash(doc);
  const base = viewerBaseUrl.split("#")[0];
  return {
    url: `${base}#${hash}`,
    hash,
    tooLong: hash.length > MAX_HASH_PAYLOAD_CHARS,
  };
}
