import { isValidAiBaseUrl } from "@/lib/ai/config";
import { assertSafeAiUrl } from "@/lib/ai/ssrf";
import type { AiWebSource } from "@/lib/ai/client";

export interface WebSearchSnippet {
  title: string;
  url: string;
  content: string;
}

export interface WebSearchResponse {
  results: WebSearchSnippet[];
  sources: AiWebSource[];
  error?: string;
}

function normalizeSearxngUrl(raw: string): string | null {
  const clean = raw.trim().replace(/\/+$/, "");
  if (!clean) return null;
  if (!isValidAiBaseUrl(clean)) return null;
  return clean;
}

/**
 * Consulta una instancia opcional de SearXNG con format=json.
 * Devuelve hasta `limit` fragmentos sanitizados (solo http/https).
 */
export async function searchWithSearxng(
  rawBaseUrl: string,
  query: string,
  opts?: { language?: "es" | "en"; limit?: number; timeoutMs?: number }
): Promise<WebSearchResponse> {
  const baseUrl = normalizeSearxngUrl(rawBaseUrl);
  if (!baseUrl || !(await assertSafeAiUrl(baseUrl))) {
    return { results: [], sources: [], error: "Invalid SearXNG URL" };
  }
  const cleanQuery = query.trim().slice(0, 220);
  if (!cleanQuery) {
    return { results: [], sources: [] };
  }

  const limit = Math.min(Math.max(opts?.limit ?? 5, 1), 8);
  const timeoutMs = opts?.timeoutMs ?? 8000;
  const lang = opts?.language === "en" ? "en" : "es";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const parsedBase = new URL(baseUrl);
    if (parsedBase.protocol !== "http:" && parsedBase.protocol !== "https:") {
      return { results: [], sources: [], error: "Invalid SearXNG URL" };
    }
    const cleanBasePath = parsedBase.pathname.replace(/\/+$/, "");
    const safeUrl = new URL(`${cleanBasePath}/search`, parsedBase.origin);
    safeUrl.searchParams.set("q", cleanQuery);
    safeUrl.searchParams.set("format", "json");
    safeUrl.searchParams.set("language", lang);

    if (!(await assertSafeAiUrl(safeUrl.toString()))) {
      return { results: [], sources: [], error: "Invalid SearXNG URL" };
    }

    const res = await fetch(safeUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        results: [],
        sources: [],
        error: `SearXNG HTTP ${res.status}`,
      };
    }

    const rawText = await res.text();
    if (rawText.length > 512 * 1024) {
      return { results: [], sources: [], error: "SearXNG response too large" };
    }
    const data = JSON.parse(rawText) as {
      results?: Array<{ title?: unknown; url?: unknown; content?: unknown }>;
    };
    const rawItems = Array.isArray(data.results) ? data.results : [];

    const seen = new Set<string>();
    const results: WebSearchSnippet[] = [];
    const sources: AiWebSource[] = [];

    for (const item of rawItems) {
      if (!item || typeof item !== "object") continue;
      const rawUrl = typeof item.url === "string" ? item.url.trim() : "";
      if (!rawUrl) continue;
      let href: string;
      let hostname: string;
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
        href = parsed.toString();
        hostname = parsed.hostname.replace(/^www\./, "");
      } catch {
        continue;
      }
      if (seen.has(href)) continue;
      seen.add(href);

      const title =
        typeof item.title === "string" && item.title.trim()
          ? item.title.trim().slice(0, 90)
          : hostname;
      const content =
        typeof item.content === "string" && item.content.trim()
          ? item.content.trim().slice(0, 260)
          : "";

      results.push({ title, url: href, content });
      sources.push({ title, url: href });
      if (results.length >= limit) break;
    }

    return { results, sources };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "SearXNG timeout"
        : "SearXNG unreachable";
    return { results: [], sources: [], error: msg };
  } finally {
    clearTimeout(timer);
  }
}
