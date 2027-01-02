import {
  AI_OPENAI_COMPAT_BASE_URLS,
  type AiResolvedConfig,
} from "@/lib/ai/config";
import { assertSafeAiUrl } from "@/lib/ai/ssrf";

export interface AiWebSource {
  title: string;
  url: string;
}

export interface AiGenerateOptions {
  system?: string;
  prompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  /** Activa búsqueda web nativa (actualmente Google Search grounding en Gemini). */
  webSearch?: boolean;
}

export interface AiGenerateResult {
  text: string | null;
  error?: string;
  sources?: AiWebSource[];
  usage?: {
    inputTokens: number;
    outputTokens: number;
  };
}

function sanitizeWebSources(rawChunks: unknown): AiWebSource[] {
  if (!Array.isArray(rawChunks)) return [];
  const seen = new Set<string>();
  const out: AiWebSource[] = [];
  for (const chunk of rawChunks) {
    if (!chunk || typeof chunk !== "object") continue;
    const web = (chunk as { web?: { uri?: unknown; title?: unknown } }).web;
    const rawUri = typeof web?.uri === "string" ? web.uri.trim() : "";
    if (!rawUri) continue;
    try {
      const parsed = new URL(rawUri);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
      const href = parsed.toString();
      if (seen.has(href)) continue;
      seen.add(href);
      const title =
        typeof web?.title === "string" && web.title.trim()
          ? web.title.trim().slice(0, 80)
          : parsed.hostname.replace(/^www\./, "");
      out.push({ title, url: href });
      if (out.length >= 5) break;
    } catch {
      continue;
    }
  }
  return out;
}

function buildAbortSignal(timeoutMs: number): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

/**
 * Cliente unificado de IA opcional para GastroMap:
 * Gemini, Claude (Anthropic), OpenAI, Groq, OpenRouter y Ollama (compatible OpenAI).
 * Nunca registra ni devuelve la clave API.
 */
export async function generateAiText(
  config: AiResolvedConfig,
  options: AiGenerateOptions
): Promise<AiGenerateResult> {
  if (config.provider === "disabled") {
    return { text: null, error: "AI is disabled" };
  }
  if (config.baseUrl && !(await assertSafeAiUrl(config.baseUrl))) {
    return { text: null, error: "Invalid AI base URL" };
  }

  const timeoutMs = Math.min(Math.max(Number(options.timeoutMs ?? 15000) || 15000, 1000), 60000);
  const temperature = options.temperature ?? 0.2;
  const maxTokens = Math.min(Math.max(Number(options.maxTokens ?? 512) || 512, 32), 8192);
  const { signal, cleanup } = buildAbortSignal(timeoutMs);

  try {
    if (config.provider === "gemini") {
      if (!config.apiKey) return { text: null, error: "Missing Gemini API key" };
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`;
      const useWebSearch = Boolean(options.webSearch);
      const body: Record<string, unknown> = {
        contents: [{ role: "user", parts: [{ text: options.prompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
          // Google Search grounding no es compatible con responseMimeType JSON en todos los modelos
          ...(options.jsonMode && !useWebSearch ? { responseMimeType: "application/json" } : {}),
        },
      };
      if (useWebSearch) {
        body.tools = [{ google_search: {} }];
      }
      if (options.system) {
        body.systemInstruction = { parts: [{ text: options.system }] };
      }
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": config.apiKey,
        },
        body: JSON.stringify(body),
        redirect: "error",
        signal,
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null) as { error?: { message?: string } } | null;
        const detail = errBody?.error?.message?.slice(0, 140);
        return { text: null, error: detail ? `Gemini ${res.status}: ${detail}` : `Gemini HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
          groundingMetadata?: { groundingChunks?: unknown[] };
        }>;
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? null;
      const sources = useWebSearch
        ? sanitizeWebSources(data.candidates?.[0]?.groundingMetadata?.groundingChunks)
        : undefined;
      const usage = data.usageMetadata
        ? {
            inputTokens: Math.max(0, Number(data.usageMetadata.promptTokenCount ?? 0)),
            outputTokens: Math.max(0, Number(data.usageMetadata.candidatesTokenCount ?? 0)),
          }
        : undefined;
      return text
        ? { text, usage, ...(sources && sources.length > 0 ? { sources } : {}) }
        : { text: null, error: "Empty AI response" };
    }

    if (config.provider === "claude") {
      if (!config.apiKey) return { text: null, error: "Missing Anthropic API key" };
      const body: Record<string, unknown> = {
        model: config.model,
        max_tokens: maxTokens,
        temperature,
        messages: [{ role: "user", content: options.prompt }],
      };
      if (options.system) {
        body.system = options.system;
      }
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify(body),
        redirect: "error",
        signal,
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null) as { error?: { message?: string } } | null;
        const detail = errBody?.error?.message?.slice(0, 140);
        return { text: null, error: detail ? `Claude ${res.status}: ${detail}` : `Claude HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text = data.content?.find((part) => part.type === "text")?.text?.trim() ?? null;
      const usage = data.usage
        ? {
            inputTokens: Math.max(0, Number(data.usage.input_tokens ?? 0)),
            outputTokens: Math.max(0, Number(data.usage.output_tokens ?? 0)),
          }
        : undefined;
      return text ? { text, usage } : { text: null, error: "Empty AI response" };
    }

    // OpenAI, Groq, OpenRouter o Ollama (API compatible OpenAI /chat/completions)
    const staticBase =
      config.provider === "openai" ||
      config.provider === "groq" ||
      config.provider === "openrouter"
        ? AI_OPENAI_COMPAT_BASE_URLS[config.provider]
        : "";
    const rawBase = staticBase && !config.baseUrl ? staticBase : config.baseUrl || staticBase;
    if (!rawBase) {
      return { text: null, error: "Missing AI base URL" };
    }
    const parsedBase = new URL(rawBase.replace(/\/+$/, ""));
    if (parsedBase.protocol !== "http:" && parsedBase.protocol !== "https:") {
      return { text: null, error: "Invalid AI base URL" };
    }
    const cleanPath = parsedBase.pathname.replace(/\/+$/, "");
    const endpointUrl = new URL(
      cleanPath.endsWith("/chat/completions") ? cleanPath : `${cleanPath}/chat/completions`,
      parsedBase.origin
    );
    if (!(await assertSafeAiUrl(endpointUrl.toString()))) {
      return { text: null, error: "Invalid AI base URL" };
    }
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (config.apiKey) {
      headers.Authorization = `Bearer ${config.apiKey}`;
    }

    const messages: Array<{ role: "system" | "user"; content: string }> = [];
    if (options.system) messages.push({ role: "system", content: options.system });
    messages.push({ role: "user", content: options.prompt });

    const body: Record<string, unknown> = {
      model: config.model,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(options.jsonMode && (config.provider === "openai" || config.provider === "groq")
        ? { response_format: { type: "json_object" } }
        : {}),
    };

    const res = await fetch(endpointUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      redirect: "error",
      signal,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => null) as { error?: { message?: string } } | null;
      const detail = errBody?.error?.message?.slice(0, 140);
      return { text: null, error: detail ? `AI ${res.status}: ${detail}` : `AI HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = data.choices?.[0]?.message?.content?.trim() ?? null;
    const usage = data.usage
      ? {
          inputTokens: Math.max(0, Number(data.usage.prompt_tokens ?? 0)),
          outputTokens: Math.max(0, Number(data.usage.completion_tokens ?? 0)),
        }
      : undefined;
    return text ? { text, usage } : { text: null, error: "Empty AI response" };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return { text: null, error: isAbort ? "AI request timed out" : "AI request failed" };
  } finally {
    cleanup();
  }
}

export interface AiListModelsResult {
  models: string[];
  error?: string;
}

/**
 * Consulta en tiempo real los modelos disponibles para la clave / endpoint configurado.
 */
export async function listAiModels(config: AiResolvedConfig): Promise<AiListModelsResult> {
  if (config.provider === "disabled") {
    return { models: [], error: "AI is disabled" };
  }
  if (config.baseUrl && !(await assertSafeAiUrl(config.baseUrl))) {
    return { models: [], error: "Invalid AI base URL" };
  }

  const { signal, cleanup } = buildAbortSignal(10000);
  try {
    if (config.provider === "gemini") {
      if (!config.apiKey) return { models: [], error: "Missing Gemini API key" };
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
        headers: { "x-goog-api-key": config.apiKey },
        redirect: "error",
        signal,
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        const detail = errBody?.error?.message?.slice(0, 120);
        return { models: [], error: detail ? `Gemini ${res.status}: ${detail}` : `Gemini HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
      };
      const models = (data.models ?? [])
        .filter((m) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
        .map((m) => (m.name ?? "").replace(/^models\//, "").trim())
        .filter(Boolean)
        .sort();
      return { models };
    }

    if (config.provider === "claude") {
      if (!config.apiKey) return { models: [], error: "Missing Anthropic API key" };
      const res = await fetch("https://api.anthropic.com/v1/models", {
        headers: {
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        },
        redirect: "error",
        signal,
      });
      if (!res.ok) {
        return { models: [], error: `Claude HTTP ${res.status}` };
      }
      const data = (await res.json()) as { data?: Array<{ id?: string }> };
      const models = (data.data ?? [])
        .map((m) => (m.id ?? "").trim())
        .filter(Boolean)
        .sort();
      return { models };
    }

    const staticBase =
      config.provider === "openai" ||
      config.provider === "groq" ||
      config.provider === "openrouter"
        ? AI_OPENAI_COMPAT_BASE_URLS[config.provider]
        : "";
    const rawBase = staticBase && !config.baseUrl ? staticBase : config.baseUrl || staticBase;
    if (!rawBase) return { models: [], error: "Missing AI base URL" };
    const parsedBase = new URL(rawBase.replace(/\/+$/, ""));
    if (parsedBase.protocol !== "http:" && parsedBase.protocol !== "https:") {
      return { models: [], error: "Invalid AI base URL" };
    }
    const cleanPath = parsedBase.pathname.replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
    const modelsUrl = new URL(`${cleanPath}/models`, parsedBase.origin);
    if (!(await assertSafeAiUrl(modelsUrl.toString()))) {
      return { models: [], error: "Invalid AI base URL" };
    }
    const headers: Record<string, string> = {};
    if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
    const res = await fetch(modelsUrl, { headers, redirect: "error", signal });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      const detail = errBody?.error?.message?.slice(0, 120);
      return { models: [], error: detail ? `AI ${res.status}: ${detail}` : `AI HTTP ${res.status}` };
    }
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    const models = (data.data ?? [])
      .map((m) => (m.id ?? "").trim())
      .filter(Boolean)
      .sort((a, b) => {
        if (config.provider === "openrouter") {
          const aFree = a.endsWith(":free") ? 0 : 1;
          const bFree = b.endsWith(":free") ? 0 : 1;
          if (aFree !== bFree) return aFree - bFree;
        }
        return a.localeCompare(b);
      });
    return { models };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return { models: [], error: isAbort ? "Request timed out" : "Could not list models" };
  } finally {
    cleanup();
  }
}
