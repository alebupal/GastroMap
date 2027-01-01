export type AiProvider =
  | "disabled"
  | "gemini"
  | "claude"
  | "openai"
  | "groq"
  | "openrouter"
  | "ollama";

export type AiWebSearchMode = "off" | "gemini" | "searxng";

export interface AiPublicStatus {
  enabled: boolean;
  provider: AiProvider;
  model: string | null;
  webSearchEnabled?: boolean;
  webSearchMode?: AiWebSearchMode;
}

export interface AiResolvedConfig {
  provider: AiProvider;
  model: string;
  baseUrl: string | null;
  apiKey: string | null;
  webSearchEnabled?: boolean;
  webSearchMode?: AiWebSearchMode;
  searxngUrl?: string | null;
  source: "db" | "env" | "none";
}

export const AI_SETTING_KEYS = {
  provider: "ai_provider",
  model: "ai_model",
  baseUrl: "ai_base_url",
  apiKeyEncrypted: "ai_api_key_encrypted",
  webSearch: "ai_web_search",
  webSearchMode: "ai_web_search_mode",
  searxngUrl: "ai_searxng_url",
} as const;

export function normalizeAiWebSearchMode(raw: string | null | undefined, legacyEnabled?: boolean): AiWebSearchMode {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "gemini" || v === "searxng" || v === "off") return v;
  return legacyEnabled ? "gemini" : "off";
}

export const AI_DEFAULT_MODELS: Record<Exclude<AiProvider, "disabled">, string> = {
  gemini: "gemini-3.5-flash-lite",
  claude: "claude-3-5-haiku-latest",
  openai: "gpt-4o-mini",
  groq: "llama-3.3-70b-versatile",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
  ollama: "llama3.2",
};

export const AI_OPENAI_COMPAT_BASE_URLS: Partial<Record<AiProvider, string>> = {
  openai: "https://api.openai.com/v1",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
};

export function normalizeAiProvider(raw: string | null | undefined): AiProvider {
  const value = (raw ?? "").trim().toLowerCase();
  if (
    value === "gemini" ||
    value === "claude" ||
    value === "openai" ||
    value === "groq" ||
    value === "openrouter" ||
    value === "ollama"
  ) {
    return value;
  }
  return "disabled";
}

const DEFAULT_ALLOWED_INTERNAL_AI_HOSTS = [
  "searxng",
  "ollama",
  "host.docker.internal",
  "localhost",
  "127.0.0.1",
];

function getAllowedInternalAiHosts(): Set<string> {
  const raw = process.env.AI_ALLOWED_INTERNAL_HOSTS;
  const list =
    raw !== undefined
      ? raw
          .split(",")
          .map((h) => h.trim().toLowerCase())
          .filter(Boolean)
      : DEFAULT_ALLOWED_INTERNAL_AI_HOSTS;
  return new Set(list);
}

/**
 * Extrae una dirección IPv4 (4 octetos) desde IPv4 estándar o IPv6-mapped IPv4
 * tanto en notación decimal (`::ffff:169.254.169.254`) como hexadecimal (`::ffff:a9fe:a9fe`).
 */
export function extractIpv4Octets(rawHost: string): [number, number, number, number] | null {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, "");
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const nums = ipv4Match.slice(1).map(Number);
    if (nums.every((n) => n >= 0 && n <= 255)) {
      return [nums[0], nums[1], nums[2], nums[3]];
    }
    return null;
  }
  const mappedDec = /^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (mappedDec) {
    const nums = mappedDec.slice(1).map(Number);
    if (nums.every((n) => n >= 0 && n <= 255)) {
      return [nums[0], nums[1], nums[2], nums[3]];
    }
    return null;
  }
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff];
  }
  return null;
}

/** Bloquea siempre metadatos cloud (IMDS), link-local, CGNAT y dirección nula (0.0.0.0 / ::). */
export function isAlwaysBlockedIpOrHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/\.+$/, "").replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "metadata.google.internal" ||
    host === "metadata" ||
    host === "100.100.100.200" ||
    host === "fd00:ec2::254" ||
    host === "::" ||
    host === "0:0:0:0:0:0:0:0" ||
    /^fe[89ab][0-9a-f]:/i.test(host)
  ) {
    return true;
  }
  const octets = extractIpv4Octets(host);
  if (octets) {
    const [a, b] = octets;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local / AWS/GCP/Azure IMDS
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT / Alibaba IMDS
  }
  return false;
}

/** Detecta IPs privadas (RFC1918 / ULA) o loopback (127.0.0.0/8, ::1). */
export function isPrivateOrLoopbackIp(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/\.+$/, "").replace(/^\[|\]$/g, "");
  if (host === "::1" || host === "localhost" || host.startsWith("fc") || host.startsWith("fd")) {
    return true;
  }
  const octets = extractIpv4Octets(host);
  if (octets) {
    const [a, b] = octets;
    if (a === 127) return true; // Loopback
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
  }
  return false;
}

export function isAllowedInternalAiHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/\.+$/, "").replace(/^\[|\]$/g, "");
  return getAllowedInternalAiHosts().has(host);
}

export function isValidAiBaseUrl(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase().replace(/\.+$/, "").replace(/^\[|\]$/g, "");
    if (isAlwaysBlockedIpOrHost(host)) return false;
    // Hosts privados/loopback solo si están autorizados explícitamente (p. ej. searxng, ollama)
    if (isPrivateOrLoopbackIp(host) && !isAllowedInternalAiHost(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function aiProviderRequiresApiKey(provider: AiProvider): boolean {
  return provider !== "disabled" && provider !== "ollama";
}

export function getEnvAiConfig(): AiResolvedConfig | null {
  const provider = normalizeAiProvider(process.env.AI_PROVIDER);
  if (provider === "disabled") return null;
  const model = process.env.AI_MODEL?.trim() || AI_DEFAULT_MODELS[provider];
  const baseUrl = process.env.AI_BASE_URL?.trim() || null;
  const apiKey = process.env.AI_API_KEY?.trim() || null;
  if (aiProviderRequiresApiKey(provider) && !apiKey) {
    return null;
  }
  if (provider === "ollama" && (!baseUrl || !isValidAiBaseUrl(baseUrl))) {
    return null;
  }
  return { provider, model, baseUrl, apiKey, source: "env" };
}
