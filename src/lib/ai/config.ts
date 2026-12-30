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

export function isValidAiBaseUrl(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase().replace(/\.+$/, "").replace(/^\[|\]$/g, "");
    // Bloquear metadatos de cloud e IPs link-local / CGNAT IMDS (anti-SSRF)
    if (
      host === "metadata.google.internal" ||
      host === "metadata" ||
      host === "100.100.100.200" ||
      host === "fd00:ec2::254" ||
      host.startsWith("169.254.") ||
      host.startsWith("::ffff:169.254.")
    ) {
      return false;
    }
    const cgnat = /^100\.(\d{1,3})\./.exec(host);
    if (cgnat) {
      const second = Number(cgnat[1]);
      if (second >= 64 && second <= 127) return false;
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
