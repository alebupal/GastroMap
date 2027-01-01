"use server";

import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, tags as tagsTable } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { buildScopeKey, getActiveWorkspace, getGroupMembership } from "@/lib/workspace";
import { decryptApiKey, encryptApiKey, maskApiKey } from "@/lib/places-api";
import { generateAiText, listAiModels, type AiGenerateOptions, type AiWebSource } from "@/lib/ai/client";
import { searchWithSearxng } from "@/lib/ai/web-search";
import {
  AI_USAGE_SETTING_KEY,
  applyAiUsage,
  emptyAiUsageStats,
  parseAiUsageStats,
  type AiUsageStats,
} from "@/lib/ai/usage";
import {
  AI_DEFAULT_MODELS,
  AI_SETTING_KEYS,
  aiProviderRequiresApiKey,
  getEnvAiConfig,
  isValidAiBaseUrl,
  normalizeAiProvider,
  normalizeAiWebSearchMode,
  type AiProvider,
  type AiPublicStatus,
  type AiResolvedConfig,
  type AiWebSearchMode,
} from "@/lib/ai/config";
import {
  extractJsonObject,
  sanitizePriceLevels,
  sanitizeStringArray,
  type AiCommentsSummary,
  type AiEnrichedPlaceDraft,
  type AiImportedPlaceItem,
  type AiItineraryDayPlan,
  type AiTagsDishesSuggestion,
  type NaturalFilterAiResult,
  type ParsedQuickNoteAiSuggestion,
} from "@/lib/ai/parsers";

export type {
  AiCommentsSummary,
  AiEnrichedPlaceDraft,
  AiImportedPlaceItem,
  AiItineraryDayPlan,
  AiTagsDishesSuggestion,
  AiUsageStats,
  NaturalFilterAiResult,
  ParsedQuickNoteAiSuggestion,
};

export interface AdminAiSettingsView {
  provider: AiProvider;
  model: string;
  baseUrl: string;
  hasApiKey: boolean;
  maskedApiKey: string | null;
  webSearchEnabled: boolean;
  webSearchMode: AiWebSearchMode;
  searxngUrl: string;
  source: "db" | "env" | "none";
}

async function resolveAiConfig(): Promise<AiResolvedConfig | null> {
  const keys = Object.values(AI_SETTING_KEYS);
  const rows = await db
    .select({ key: appSettings.key, value: appSettings.value })
    .from(appSettings)
    .where(inArray(appSettings.key, keys));

  const map = new Map(rows.map((r) => [r.key, r.value]));
  const dbProviderRaw = map.get(AI_SETTING_KEYS.provider);
  if (dbProviderRaw !== undefined) {
    const provider = normalizeAiProvider(dbProviderRaw);
    if (provider === "disabled") return null;
    const model = map.get(AI_SETTING_KEYS.model)?.trim() || AI_DEFAULT_MODELS[provider];
    const baseUrl = map.get(AI_SETTING_KEYS.baseUrl)?.trim() || null;
    const apiKey = decryptApiKey(map.get(AI_SETTING_KEYS.apiKeyEncrypted));
    if (aiProviderRequiresApiKey(provider) && !apiKey) return null;
    if (provider === "ollama" && (!baseUrl || !isValidAiBaseUrl(baseUrl))) return null;
    const legacyWebSearch = map.get(AI_SETTING_KEYS.webSearch) === "true";
    const webSearchMode = normalizeAiWebSearchMode(map.get(AI_SETTING_KEYS.webSearchMode), legacyWebSearch);
    const searxngUrl = map.get(AI_SETTING_KEYS.searxngUrl)?.trim() || null;
    const webSearchEnabled =
      (webSearchMode === "gemini" && provider === "gemini") ||
      (webSearchMode === "searxng" && Boolean(searxngUrl && isValidAiBaseUrl(searxngUrl)));
    return {
      provider,
      model,
      baseUrl,
      apiKey,
      webSearchEnabled,
      webSearchMode,
      searxngUrl,
      source: "db",
    };
  }

  return getEnvAiConfig();
}

export async function getAiStatusAction(): Promise<AiPublicStatus> {
  const user = await getCurrentUser();
  if (!user) return { enabled: false, provider: "disabled", model: null, webSearchEnabled: false, webSearchMode: "off" };
  const cfg = await resolveAiConfig();
  if (!cfg) return { enabled: false, provider: "disabled", model: null, webSearchEnabled: false, webSearchMode: "off" };
  const mode: AiWebSearchMode = cfg.webSearchMode ?? "off";
  const active =
    (mode === "gemini" && cfg.provider === "gemini") ||
    (mode === "searxng" && Boolean(cfg.searxngUrl));
  return {
    enabled: true,
    provider: cfg.provider,
    model: cfg.model,
    webSearchEnabled: active,
    webSearchMode: active ? mode : "off",
  };
}

export async function getAdminAiSettingsAction(): Promise<{
  settings?: AdminAiSettingsView;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return { error: "Unauthorized" };

  const cfg = await resolveAiConfig();
  if (cfg) {
    return {
      settings: {
        provider: cfg.provider,
        model: cfg.model,
        baseUrl: cfg.baseUrl ?? "",
        hasApiKey: Boolean(cfg.apiKey),
        maskedApiKey: maskApiKey(cfg.apiKey),
        webSearchEnabled: Boolean(cfg.webSearchEnabled),
        webSearchMode: cfg.webSearchMode ?? "off",
        searxngUrl: cfg.searxngUrl ?? "",
        source: cfg.source,
      },
    };
  }

  return {
    settings: {
      provider: "disabled",
      model: "",
      baseUrl: "",
      hasApiKey: false,
      maskedApiKey: null,
      webSearchEnabled: false,
      webSearchMode: "off",
      searxngUrl: "",
      source: "none",
    },
  };
}

async function upsertSetting(key: string, value: string): Promise<void> {
  await db
    .insert(appSettings)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value, updatedAt: new Date() },
    });
}

export async function saveAdminAiSettingsAction(input: {
  provider: AiProvider;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  webSearchEnabled?: boolean;
  webSearchMode?: AiWebSearchMode;
  searxngUrl?: string;
  clearApiKey?: boolean;
}): Promise<{ ok?: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return { error: "Unauthorized" };

  const { getDemoAutoResetConfig } = await import("@/lib/demo-auto-reset");
  if ((await getDemoAutoResetConfig()).locked) {
    return { error: "La configuración de IA está bloqueada en esta instancia demo." };
  }

  const provider = normalizeAiProvider(input.provider);
  const baseUrl = (input.baseUrl ?? "").trim();
  if (baseUrl && !isValidAiBaseUrl(baseUrl)) {
    return { error: "Invalid base URL" };
  }
  const searxngUrl = (input.searxngUrl ?? "").trim();
  if (searxngUrl && !isValidAiBaseUrl(searxngUrl)) {
    return { error: "Invalid SearXNG URL" };
  }

  const model =
    provider === "disabled"
      ? ""
      : (input.model ?? "").trim() || AI_DEFAULT_MODELS[provider];

  await upsertSetting(AI_SETTING_KEYS.provider, provider);
  await upsertSetting(AI_SETTING_KEYS.model, model);
  await upsertSetting(AI_SETTING_KEYS.baseUrl, baseUrl);
  if (typeof input.webSearchMode === "string") {
    const mode = normalizeAiWebSearchMode(input.webSearchMode);
    await upsertSetting(AI_SETTING_KEYS.webSearchMode, mode);
    await upsertSetting(AI_SETTING_KEYS.webSearch, mode === "gemini" ? "true" : "false");
  } else if (typeof input.webSearchEnabled === "boolean") {
    await upsertSetting(AI_SETTING_KEYS.webSearch, input.webSearchEnabled ? "true" : "false");
    await upsertSetting(AI_SETTING_KEYS.webSearchMode, input.webSearchEnabled ? "gemini" : "off");
  }
  if (typeof input.searxngUrl === "string") {
    await upsertSetting(AI_SETTING_KEYS.searxngUrl, searxngUrl);
  }

  if (input.clearApiKey) {
    await db.delete(appSettings).where(eq(appSettings.key, AI_SETTING_KEYS.apiKeyEncrypted));
  } else if (input.apiKey && input.apiKey.trim()) {
    await upsertSetting(
      AI_SETTING_KEYS.apiKeyEncrypted,
      encryptApiKey(input.apiKey.trim())
    );
  }

  return { ok: true };
}

export async function testAdminSearxngAction(rawUrl: string): Promise<{
  ok: boolean;
  count?: number;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return { ok: false, error: "Unauthorized" };
  const { getDemoAutoResetConfig } = await import("@/lib/demo-auto-reset");
  if ((await getDemoAutoResetConfig()).locked) {
    return { ok: false, error: "Deshabilitado en instancia demo bloqueada." };
  }
  const url = rawUrl.trim() || "http://searxng:8080";
  const res = await searchWithSearxng(url, "restaurante Madrid", { limit: 3, timeoutMs: 6000 });
  if (res.error) return { ok: false, error: res.error };
  return { ok: true, count: res.results.length };
}

async function runTrackedAiText(
  cfg: AiResolvedConfig,
  options: AiGenerateOptions
) {
  const result = await generateAiText(cfg, options);
  if (result.text) {
    try {
      const [row] = await db
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, AI_USAGE_SETTING_KEY))
        .limit(1);
      const current = parseAiUsageStats(row?.value);
      const next = applyAiUsage(
        current,
        cfg.provider,
        cfg.model,
        result.usage ?? { inputTokens: 0, outputTokens: 0 }
      );
      await upsertSetting(AI_USAGE_SETTING_KEY, JSON.stringify(next));
    } catch {
      // No bloquear la respuesta de IA si falla la métrica
    }
  }
  return result;
}

export async function getAdminAiUsageAction(): Promise<{
  usage?: AiUsageStats;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return { error: "Unauthorized" };
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, AI_USAGE_SETTING_KEY))
    .limit(1);
  return { usage: parseAiUsageStats(row?.value) };
}

export async function resetAdminAiUsageAction(): Promise<{
  usage?: AiUsageStats;
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return { error: "Unauthorized" };
  const empty = emptyAiUsageStats();
  await upsertSetting(AI_USAGE_SETTING_KEY, JSON.stringify(empty));
  return { usage: empty };
}

async function requireConfiguredAi(options?: { webSearch?: boolean }) {
  const user = await getCurrentUser();
  if (!user) return { error: "Unauthorized" as const };
  const { rateLimitByKey } = await import("@/lib/rate-limit");
  const rl = rateLimitByKey(
    options?.webSearch ? "ai_web_search" : "ai_user",
    user.id,
    options?.webSearch ? 15 : 40,
    10 * 60 * 1000
  );
  if (!rl.allowed) {
    return {
      error: `Has alcanzado el límite temporal de peticiones de IA. Espera ${rl.retryAfterSec}s.` as const,
    };
  }
  const cfg = await resolveAiConfig();
  if (!cfg) return { error: "AI is not configured" as const };
  return { cfg, user };
}

export async function parseQuickNoteWithAiAction(
  noteText: string
): Promise<{ suggestion?: ParsedQuickNoteAiSuggestion; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };
  const clean = noteText.trim().slice(0, 500);
  if (!clean) return { error: "Empty note" };

  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    temperature: 0.1,
    maxTokens: 300,
    system:
      'Extract restaurant details from a short note. Return strict JSON: {"title": string, "city": string|null, "priceLevel": 1|2|3|4|null, "tags": string[], "notes": string}. Max 5 lowercase tags without #. Never invent addresses or coordinates.',
    prompt: clean,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };

  const parsed = extractJsonObject(result.text);
  if (!parsed) return { error: "Invalid AI JSON response" };

  const title = typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : clean;
  const city = typeof parsed.city === "string" && parsed.city.trim() ? parsed.city.trim() : null;
  const rawPrice = Number(parsed.priceLevel);
  const priceLevel: 1 | 2 | 3 | 4 | null =
    rawPrice === 1 || rawPrice === 2 || rawPrice === 3 || rawPrice === 4 ? rawPrice : null;
  const tags = sanitizeStringArray(parsed.tags, 5, true);
  const notes = typeof parsed.notes === "string" ? parsed.notes.trim() : clean;
  return { suggestion: { title, city, priceLevel, tags, notes } };
}

/** 1. Filtros en lenguaje natural ("algo barato con terraza en Madrid sin probar"). */
export async function parseNaturalFilterWithAiAction(input: {
  prompt: string;
  availableCities: string[];
  availableTags: string[];
}): Promise<{ filter?: NaturalFilterAiResult; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };
  const clean = input.prompt.trim().slice(0, 300);
  if (!clean) return { error: "Empty query" };

  const citiesHint = input.availableCities.slice(0, 40).join(", ");
  const tagsHint = input.availableTags.slice(0, 50).join(", ");

  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    temperature: 0.1,
    maxTokens: 280,
    system: [
      'Convert a restaurant search request into strict JSON filters:',
      '{"query": string, "city": string|null, "neighborhood": string|null, "nearMe": boolean, "priceLevels": number[], "tags": string[], "minRating": number|null, "experience": "all"|"untried"|"visited_by_me"|"favorite"|"pending"}.',
      'Rules:',
      '- Set "query" to a concise keyword ONLY if the user names a specific restaurant, dish, pastry, or cuisine (e.g. "croissant", "ramen", "Casa Lucio"). NEVER copy the whole sentence or generic filter words (like "algo", "sitio", "me apetece", "barato", "económico", "caro", "cerca de mí", "no probado", "por descubrir", "favorito", "quiero ir") into "query".',
      '- Set "nearMe" to true when the user says "cerca de mí", "cerca", "a mi alrededor", "near me", or "nearby". Otherwise false.',
      '- Set "neighborhood" to a specific district/neighborhood/area if mentioned (e.g. "centro", "albaicín", "realejo", "chueca", "malasaña", "triana", "gràcia"). Otherwise null.',
      '- Map priceLevels strictly: 1 = cheap/barato/<20€, 2 = mid/medio/20-30€, 3 = pricey/caro/30-40€, 4 = luxury/muy caro/>40€.',
      '- Map experience strictly: "untried" = not tried/no probado/por descubrir, "pending" = want to go/pendiente/quiero ir, "visited_by_me" = already visited/ya he ido/visitado, "favorite" = favorite/favorito, otherwise "all".',
      '- Only pick city/tags from the provided lists when they clearly match.',
      `Available cities: [${citiesHint}]. Available tags: [${tagsHint}].`,
    ].join(" "),
    prompt: clean,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };

  const parsed = extractJsonObject(result.text);
  if (!parsed) return { error: "Invalid AI JSON response" };

  const expRaw = String(parsed.experience ?? "all");
  const experience: NaturalFilterAiResult["experience"] =
    expRaw === "untried" || expRaw === "visited_by_me" || expRaw === "favorite" || expRaw === "pending"
      ? expRaw
      : "all";
  const rawRating = Number(parsed.minRating);
  const minRating = Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 10 ? Math.round(rawRating) : null;
  const priceLevels = sanitizePriceLevels(parsed.priceLevels);
  const city = typeof parsed.city === "string" && parsed.city.trim() ? parsed.city.trim() : null;
  const neighborhood =
    typeof parsed.neighborhood === "string" && parsed.neighborhood.trim()
      ? parsed.neighborhood.trim().slice(0, 60)
      : null;
  const nearMe =
    parsed.nearMe === true ||
    /\b(cerca de m[ií]|cerca|a mi alrededor|near me|nearby|close by)\b/i.test(clean);
  const tags = sanitizeStringArray(parsed.tags, 6, true);
  const hasStructuredFilters =
    Boolean(city) ||
    Boolean(neighborhood) ||
    nearMe ||
    priceLevels.length > 0 ||
    tags.length > 0 ||
    minRating !== null ||
    experience !== "all";

  let query = typeof parsed.query === "string" ? parsed.query.trim().slice(0, 100) : "";
  const norm = (s: string) => s.toLowerCase().replaceAll(/[.,;:!?¿¡"'«»]/g, "").replaceAll(/\s+/g, " ").trim();
  if (query && hasStructuredFilters) {
    const nq = norm(query);
    const nc = norm(clean);
    if (nq === nc || query.split(/\s+/).length > 4) {
      query = "";
    }
  }

  return {
    filter: {
      query,
      city,
      neighborhood,
      nearMe,
      priceLevels,
      tags,
      minRating,
      experience,
    },
  };
}

/** 2. Sugerir #tags (priorizando los existentes) y platos estrella para un local. */
export async function suggestTagsAndDishesWithAiAction(input: {
  name: string;
  notes?: string;
  existingTags: string[];
}): Promise<{ suggestion?: AiTagsDishesSuggestion; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };
  const name = input.name.trim().slice(0, 160);
  if (!name) return { error: "Empty name" };

  const existingHint = input.existingTags.slice(0, 60).join(", ");
  const prompt = `Place: ${name}\nNotes: ${(input.notes ?? "").trim().slice(0, 600)}`;

  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    temperature: 0.2,
    maxTokens: 260,
    system:
      `Suggest concise lowercase tags (prefer reusing from [${existingHint}]) and standout dishes to order from the text. Never invent dishes not implied by the notes. Return strict JSON: {"tags": string[], "dishes": string[]}.`,
    prompt,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };

  const parsed = extractJsonObject(result.text);
  if (!parsed) return { error: "Invalid AI JSON response" };

  return {
    suggestion: {
      tags: sanitizeStringArray(parsed.tags, 6, true),
      dishes: sanitizeStringArray(parsed.dishes, 5, false),
    },
  };
}

/** 2b. Enriquecer / auditar borrador tras pegar enlace/texto o desde el editor (etiquetas con sinónimos, separación tag vs. plato, ocasiones, precio y nota resumen). Nunca inventa coordenadas ni dirección. */
export async function enrichPlaceDraftWithAiAction(input: {
  name: string;
  city?: string;
  rawPastedText?: string;
  description?: string;
  existingTags: string[];
  availableOccasions: Array<{ id: string; name: string }>;
  currentTags?: string[];
  currentOccasions?: string[];
  currentDishes?: string[];
  tagSynonyms?: Record<string, string[]>;
  groupId?: string | null;
  useWebSearch?: boolean;
  locale?: "es" | "en";
}): Promise<{ enrichment?: AiEnrichedPlaceDraft; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };

  const name = input.name.trim().slice(0, 160);
  const rawText = (input.rawPastedText ?? "").trim().slice(0, 700);
  const desc = (input.description ?? "").trim().slice(0, 700);
  if (!name && !rawText && !desc) return { error: "Empty place data" };

  // Resolver scopeKey del espacio activo (nunca filtrar etiquetas de otros grupos/usuarios)
  let targetGroupId: string | null = null;
  if (input.groupId !== undefined) {
    if (input.groupId) {
      const m = await getGroupMembership(guard.user.id, input.groupId);
      if (!m.isMember && guard.user.role !== "admin") {
        return { error: "Unauthorized" };
      }
      targetGroupId = input.groupId;
    }
  } else {
    const ws = await getActiveWorkspace();
    targetGroupId = ws?.mode === "group" ? ws.groupId : null;
  }
  const activeScopeKey = buildScopeKey(targetGroupId, guard.user.id);

  // Load tag synonyms automatically scoped strictly to the active workspace
  const synMap = new Map<string, string[]>();
  if (input.tagSynonyms) {
    for (const [k, list] of Object.entries(input.tagSynonyms)) {
      if (Array.isArray(list) && list.length > 0) {
        synMap.set(k.toLowerCase().slice(0, 50), list.map((s) => String(s).trim().slice(0, 50)).filter(Boolean).slice(0, 6));
      }
    }
  } else {
    try {
      const dbTags = await db
        .select({ id: tagsTable.id, synonyms: tagsTable.synonyms })
        .from(tagsTable)
        .where(eq(tagsTable.scopeKey, activeScopeKey))
        .limit(200);
      for (const row of dbTags) {
        const list = Array.isArray(row.synonyms)
          ? row.synonyms.map((s) => String(s || "").trim().slice(0, 50)).filter(Boolean)
          : [];
        if (list.length > 0) {
          const prev = synMap.get(row.id.toLowerCase()) ?? [];
          synMap.set(row.id.toLowerCase(), Array.from(new Set([...prev, ...list])).slice(0, 6));
        }
      }
    } catch {
      // Fallback cleanly without synonyms if query fails
    }
  }

  const allTags = Array.from(new Set([...input.existingTags, ...synMap.keys()]))
    .map((t) => t.trim().slice(0, 50))
    .filter(Boolean)
    .slice(0, 140);
  const existingHint = allTags
    .map((tag) => {
      const syns = synMap.get(tag.toLowerCase());
      return syns && syns.length > 0 ? `${tag} (${syns.slice(0, 4).join(", ")})` : tag;
    })
    .join(", ");

  const occHint = input.availableOccasions
    .slice(0, 25)
    .map((o) => `${String(o.id).slice(0, 40)}:${String(o.name).slice(0, 60)}`)
    .join(", ");
  const validOccIds = new Set(input.availableOccasions.map((o) => o.id));
  const langHint = input.locale === "en" ? "English" : "Spanish";
  const currentTagsClean = (input.currentTags ?? [])
    .map((t) => t.trim().toLowerCase().slice(0, 50))
    .filter(Boolean)
    .slice(0, 30);
  const currentTagsSet = new Set(currentTagsClean);
  const isAuditMode = currentTagsClean.length > 0 || (input.currentOccasions?.length ?? 0) > 0;

  const mode: AiWebSearchMode = guard.cfg.webSearchMode ?? "off";
  const useGeminiSearch =
    Boolean(input.useWebSearch) &&
    mode === "gemini" &&
    guard.cfg.provider === "gemini";
  const useSearxngSearch =
    Boolean(input.useWebSearch) &&
    mode === "searxng" &&
    Boolean(guard.cfg.searxngUrl);
  const canUseWebSearch = useGeminiSearch || useSearxngSearch;

  let searxngSources: AiWebSource[] = [];
  let webSearchContext = "";
  if (useSearxngSearch && guard.cfg.searxngUrl && name) {
    const rawCity = input.city?.trim() ? input.city.trim().split(",")[0].trim().slice(0, 50) : "";
    const cityPart = rawCity ? ` ${rawCity}` : "";
    const query =
      input.locale === "en"
        ? `"${name}"${cityPart} restaurant menu price`
        : `"${name}"${cityPart} restaurante carta precio`;
    const searchRes = await searchWithSearxng(guard.cfg.searxngUrl, query, {
      language: input.locale === "en" ? "en" : "es",
      limit: 5,
      timeoutMs: 8000,
    });
    if (searchRes.results.length > 0) {
      searxngSources = searchRes.sources;
      webSearchContext = searchRes.results
        .map((r, i) => `[${i + 1}] ${r.title}: ${r.content} (${r.url})`)
        .join("\n");
    }
  }

  const prompt = [
    name ? `Name: ${name}` : "",
    input.city?.trim() ? `City/Location: ${input.city.trim().slice(0, 120)}` : "",
    rawText ? `Pasted message (WhatsApp/IG/TikTok): ${rawText}` : "",
    desc ? `Description/Editorial: ${desc}` : "",
    webSearchContext ? `Web search results:\n${webSearchContext}` : "",
    currentTagsClean.length > 0 ? `Current tags: [${currentTagsClean.join(", ")}]` : "",
    input.currentOccasions && input.currentOccasions.length > 0
      ? `Current occasions: [${input.currentOccasions.join(", ")}]`
      : "",
    input.currentDishes && input.currentDishes.length > 0
      ? `Current standout dishes: [${input.currentDishes.join(", ")}]`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    webSearch: useGeminiSearch,
    temperature: 0.2,
    maxTokens: canUseWebSearch ? 900 : 480,
    timeoutMs: canUseWebSearch ? 25000 : 15000,
    system: [
      `Extract and audit structured restaurant info in ${langHint} as strict JSON (no markdown fences, no commentary outside JSON):`,
      canUseWebSearch
        ? '{"title": string|null, "priceLevel": 1|2|3|4|null, "tags": string[], "removeTags": string[], "occasionIds": string[], "dishes": string[], "summaryNote": string|null, "address": string|null, "city": string|null, "latitude": number|null, "longitude": number|null, "possibleClosed": {"isClosed": boolean, "reason": string|null}|null}.'
        : '{"title": string|null, "priceLevel": 1|2|3|4|null, "tags": string[], "removeTags": string[], "occasionIds": string[], "dishes": string[], "summaryNote": string|null}.',
      "Rules:",
      useGeminiSearch
        ? "- Use Google Search to verify whether the restaurant is permanently closed (or replaced by another business at the same address), its typical price per person, cuisine/format, signature dishes, street address, city/country, and exact coordinates if found."
        : useSearxngSearch
          ? "- Use the provided Web search results to verify whether the restaurant is permanently closed (or replaced by another business at the same address), its typical price per person, cuisine/format, signature dishes, street address, city/country, and exact coordinates if found."
          : "- Never invent addresses, coordinates, or opening status.",
      canUseWebSearch
        ? '- address/city/latitude/longitude: fill ONLY when clearly verified by search results (city formatted as "City, Country"); never guess or fabricate coordinates (return null if uncertain).'
        : "- Never invent addresses or coordinates.",
      canUseWebSearch
        ? '- possibleClosed: set {"isClosed": true, "reason": "<short reason>"} ONLY if web sources clearly indicate permanent closure or replacement; otherwise null.'
        : "",
      "- priceLevel: 1 (<20€), 2 (20-30€), 3 (30-40€), 4 (>40€), or null if unknown/not implied.",
      `- tags: 0 to 6 concise lowercase tags representing cuisine style, format, ambiance or broad specialty (e.g. tapas, italiano, asiatico, brasa, terraza, vinos, pasteleria, tartadequeso). Strongly prefer canonical IDs from [${existingHint}]. If a word matches a synonym in parentheses, ALWAYS return the canonical tag ID, never the synonym. If you have NO reliable evidence of the restaurant's cuisine (neither in the text/description nor in web search results), return [] instead of guessing generic tags like "casera" or "tradicional".`,
      "- Strict tag vs. dish rule: NEVER put specific single menu dishes (e.g. croquetas, codillo, cachopo, torrija, patatas bravas, naan) in tags — put them in dishes.",
      isAuditMode
        ? "- removeTags: list ONLY tags from Current tags that clearly contradict the place description/type, are duplicates of synonyms, or are specific dish names that belong in dishes. Empty array if all current tags are valid."
        : "- removeTags: always return [].",
      `- occasionIds: 1 to 3 matching IDs ONLY from [${occHint}].`,
      "- dishes: up to 5 standout dishes explicitly mentioned or strongly implied by the text/description; empty array if none.",
      "- summaryNote: rich, concrete 2-3 sentence gastronomic description (no URLs) detailing cuisine type, style/atmosphere, house specialties, format (e.g. menu del dia, sharing plates, tasting menu), and approximate price/neighborhood when verified. NEVER write generic filler like 'Restaurante situado en <Ciudad>.' or repeat only the restaurant name — return null if there is no concrete culinary information.",
    ]
      .filter(Boolean)
      .join(" "),
    prompt,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };

  const parsed = extractJsonObject(result.text);
  if (!parsed) return { error: "Invalid AI JSON response" };

  const priceSymbols: Record<number, "€" | "€€" | "€€€" | "€€€€"> = {
    1: "€",
    2: "€€",
    3: "€€€",
    4: "€€€€",
  };
  const levels = sanitizePriceLevels(parsed.priceLevel !== undefined && parsed.priceLevel !== null ? [parsed.priceLevel] : []);
  const priceRange = levels.length > 0 ? priceSymbols[levels[0]] : null;

  const rawOccs = Array.isArray(parsed.occasionIds) ? parsed.occasionIds : [];
  const occasionIds = rawOccs
    .map((id) => String(id).trim())
    .filter((id) => validOccIds.has(id))
    .slice(0, 3);

  const removeTags = sanitizeStringArray(parsed.removeTags, 8, true).filter((tag) =>
    currentTagsSet.has(tag)
  );

  let possibleClosed: AiEnrichedPlaceDraft["possibleClosed"] = null;
  if (canUseWebSearch && parsed.possibleClosed && typeof parsed.possibleClosed === "object") {
    const pc = parsed.possibleClosed as { isClosed?: unknown; reason?: unknown };
    if (pc.isClosed === true) {
      possibleClosed = {
        isClosed: true,
        reason: typeof pc.reason === "string" && pc.reason.trim() ? pc.reason.trim().slice(0, 220) : null,
      };
    }
  }

  const finalSources =
    result.sources && result.sources.length > 0
      ? result.sources
      : searxngSources.length > 0
        ? searxngSources
        : undefined;

  const address =
    canUseWebSearch && typeof parsed.address === "string" && parsed.address.trim()
      ? parsed.address.trim().slice(0, 220)
      : null;
  const city =
    canUseWebSearch && typeof parsed.city === "string" && parsed.city.trim()
      ? parsed.city.trim().slice(0, 120)
      : null;
  const rawLat = canUseWebSearch && parsed.latitude !== null && parsed.latitude !== undefined ? Number(parsed.latitude) : NaN;
  const rawLng = canUseWebSearch && parsed.longitude !== null && parsed.longitude !== undefined ? Number(parsed.longitude) : NaN;
  const hasValidCoords =
    Number.isFinite(rawLat) &&
    Number.isFinite(rawLng) &&
    rawLat >= -90 &&
    rawLat <= 90 &&
    rawLng >= -180 &&
    rawLng <= 180 &&
    !(rawLat === 0 && rawLng === 0);

  const norm = (s: string) =>
    s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const rawSummary =
    typeof parsed.summaryNote === "string" && parsed.summaryNote.trim()
      ? parsed.summaryNote.trim().slice(0, 480)
      : null;
  const summaryNote =
    rawSummary && (!name || norm(rawSummary) !== norm(name))
      ? rawSummary
      : null;

  return {
    enrichment: {
      title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim().slice(0, 120) : null,
      priceRange,
      tags: sanitizeStringArray(parsed.tags, 6, true),
      removeTags,
      occasionIds,
      dishes: sanitizeStringArray(parsed.dishes, 5, false),
      summaryNote,
      ...(address ? { address } : {}),
      ...(city ? { city } : {}),
      ...(hasValidCoords ? { latitude: rawLat, longitude: rawLng } : {}),
      ...(possibleClosed ? { possibleClosed } : {}),
      ...(finalSources ? { sources: finalSources } : {}),
    },
  };
}

/** 3. Extraer lugares desde texto libre de WhatsApp / Notas. */
export async function parseFreeformListWithAiAction(
  rawText: string
): Promise<{ items?: AiImportedPlaceItem[]; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };
  const clean = rawText.trim().slice(0, 3000);
  if (!clean) return { error: "Empty text" };

  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    temperature: 0.1,
    maxTokens: 800,
    system:
      'Extract restaurant recommendations from freeform chat text. Return strict JSON: {"items": [{"title": string, "city": string|null, "notes": string, "dishes": string[]}]}. Max 20 items. Do not invent addresses.',
    prompt: clean,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };

  const parsed = extractJsonObject(result.text);
  const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
  const items: AiImportedPlaceItem[] = rawItems
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry) => ({
      title: typeof entry.title === "string" ? entry.title.trim().slice(0, 140) : "",
      city: typeof entry.city === "string" && entry.city.trim() ? entry.city.trim().slice(0, 80) : null,
      notes: typeof entry.notes === "string" ? entry.notes.trim().slice(0, 400) : "",
      dishes: sanitizeStringArray(entry.dishes, 5, false),
    }))
    .filter((item) => item.title.length > 0)
    .slice(0, 20);

  return { items };
}

/** 4. Organizar una lista de viaje en días sugeridos (Día 1, Día 2...). */
export async function planItineraryDaysWithAiAction(input: {
  days: number;
  places: Array<{ id: string; name: string; city: string; tags: string[] }>;
}): Promise<{ plan?: AiItineraryDayPlan[]; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };
  if (input.places.length === 0) return { error: "No places" };

  const safeDays = Math.min(Math.max(Math.round(input.days) || 2, 1), 14);
  const validIds = new Set(input.places.map((p) => p.id));
  const payload = input.places
    .slice(0, 40)
    .map((p) => `${p.id} | ${p.name} | ${p.city} | ${p.tags.slice(0, 4).join(",")}`)
    .join("\n");

  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    temperature: 0.2,
    maxTokens: 900,
    system: `Group these places into ${safeDays} balanced trip days by city, neighborhood/zone and meal vibe (breakfast/brunch, tapas/lunch, dinner). Return strict JSON: {"plan": [{"placeId": string, "dayLabel": "Día 1", "stopNote": string}]}. Keep stopNote concise (short meal/time tip like "Ideal para tapear al mediodía"). Use only the given placeId values.`,
    prompt: payload,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };

  const parsed = extractJsonObject(result.text);
  const rawPlan = Array.isArray(parsed?.plan) ? parsed.plan : [];
  const plan: AiItineraryDayPlan[] = rawPlan
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry) => ({
      placeId: typeof entry.placeId === "string" ? entry.placeId.trim() : "",
      dayLabel: typeof entry.dayLabel === "string" ? entry.dayLabel.trim().slice(0, 40) : "",
      stopNote: typeof entry.stopNote === "string" ? entry.stopNote.trim().slice(0, 120) : "",
    }))
    .filter((item) => validIds.has(item.placeId) && item.dayLabel.length > 0);

  return { plan };
}

/** 5. Resumir comentarios del grupo en 2-3 líneas. */
export async function summarizePlaceCommentsWithAiAction(input: {
  placeName: string;
  comments: string[];
  locale?: "es" | "en";
}): Promise<{ summary?: AiCommentsSummary; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };
  const cleanComments = input.comments
    .map((c) => c.trim().slice(0, 400))
    .filter(Boolean)
    .slice(0, 30);
  if (cleanComments.length === 0) return { error: "No comments" };

  const langHint = input.locale === "en" ? "English" : "Spanish";
  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    temperature: 0.2,
    maxTokens: 320,
    system: `Summarize these group reviews in ${langHint}. Return strict JSON: {"summary": string, "highlights": string[], "dishesToTry": string[]}. Keep summary under 2 sentences.`,
    prompt: `Place: ${input.placeName.trim().slice(0, 140)}\nReviews:\n- ${cleanComments.join("\n- ")}`,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };

  const parsed = extractJsonObject(result.text);
  if (!parsed) return { error: "Invalid AI JSON response" };

  return {
    summary: {
      summary: typeof parsed.summary === "string" ? parsed.summary.trim() : "",
      highlights: sanitizeStringArray(parsed.highlights, 4, false),
      dishesToTry: sanitizeStringArray(parsed.dishesToTry, 5, false),
    },
  };
}

/** 6. Probar conexión con el proveedor de IA (config guardada o valores actuales del formulario). */
export async function testAdminAiConnectionAction(input?: {
  provider?: AiProvider;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
}): Promise<{ ok?: boolean; latencyMs?: number; error?: string }> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return { error: "Unauthorized" };

  const { getDemoAutoResetConfig } = await import("@/lib/demo-auto-reset");
  if ((await getDemoAutoResetConfig()).locked) {
    return { error: "Deshabilitado en instancia demo bloqueada." };
  }

  const stored = await resolveAiConfig();
  const provider = input?.provider ? normalizeAiProvider(input.provider) : stored?.provider ?? "disabled";
  if (provider === "disabled") return { error: "AI is disabled" };
  const sameProvider = stored?.provider === provider;

  const model = input?.model?.trim() || (sameProvider ? stored?.model : "") || AI_DEFAULT_MODELS[provider];
  const baseUrl = (input?.baseUrl?.trim() || (sameProvider ? stored?.baseUrl : "") || "") || null;
  const apiKey = input?.apiKey?.trim() || (sameProvider ? stored?.apiKey : "") || null;

  if (baseUrl && !isValidAiBaseUrl(baseUrl)) return { error: "Invalid base URL" };
  if (aiProviderRequiresApiKey(provider) && !apiKey) return { error: "Missing API key" };
  if (provider === "ollama" && !baseUrl) return { error: "Missing Ollama base URL" };

  const start = Date.now();
  const result = await runTrackedAiText(
    { provider, model, baseUrl, apiKey, source: stored?.source ?? "db" },
    { prompt: "Reply with the single word: OK", maxTokens: 16, temperature: 0, timeoutMs: 12000 }
  );
  const latencyMs = Date.now() - start;
  if (result.error || !result.text) {
    return { error: result.error || "Connection failed" };
  }
  return { ok: true, latencyMs };
}

/** Lista en vivo los modelos disponibles para la clave/endpoint configurado. */
export async function listAdminAiModelsAction(input?: {
  provider?: AiProvider;
  baseUrl?: string;
  apiKey?: string;
}): Promise<{ models?: string[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return { error: "Unauthorized" };

  const { getDemoAutoResetConfig } = await import("@/lib/demo-auto-reset");
  if ((await getDemoAutoResetConfig()).locked) {
    return { error: "Deshabilitado en instancia demo bloqueada." };
  }

  const stored = await resolveAiConfig();
  const provider = input?.provider ? normalizeAiProvider(input.provider) : stored?.provider ?? "disabled";
  if (provider === "disabled") return { error: "AI is disabled" };
  const sameProvider = stored?.provider === provider;

  const baseUrl = (input?.baseUrl?.trim() || (sameProvider ? stored?.baseUrl : "") || "") || null;
  const apiKey = input?.apiKey?.trim() || (sameProvider ? stored?.apiKey : "") || null;
  if (baseUrl && !isValidAiBaseUrl(baseUrl)) return { error: "Invalid base URL" };
  if (aiProviderRequiresApiKey(provider) && provider !== "openrouter" && !apiKey) {
    return { error: "Missing API key" };
  }
  if (provider === "ollama" && !baseUrl) return { error: "Missing Ollama base URL" };

  const res = await listAiModels({
    provider,
    model: (sameProvider ? stored?.model : "") || AI_DEFAULT_MODELS[provider],
    baseUrl,
    apiKey,
    source: sameProvider ? stored?.source ?? "db" : "db",
  });
  if (res.error) return { error: res.error };
  return { models: res.models };
}

/** 7. Veredicto del comparador ("¿Cuál me recomiendas?"). */
export async function recommendComparedPlacesWithAiAction(input: {
  places: Array<{ name: string; city: string; price: string; rating: number | null; tags: string[]; notes: string }>;
  locale?: "es" | "en";
}): Promise<{ verdict?: string; recommendedName?: string | null; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };
  if (input.places.length < 2) return { error: "Need at least 2 places" };

  const langHint = input.locale === "en" ? "English" : "Spanish";
  const summary = input.places
    .slice(0, 3)
    .map(
      (p) =>
        `- ${p.name} (${p.city}, ${p.price}, rating: ${p.rating ?? "N/A"}, tags: ${p.tags.slice(0, 5).join(",")}) ${p.notes.slice(0, 120)}`
    )
    .join("\n");

  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    temperature: 0.3,
    maxTokens: 360,
    system: `Compare these restaurants in ${langHint} as a short, WhatsApp-ready decision note: include 1 clear winner, brief pros/cons per option, and estimated budget per person. Return strict JSON: {"recommendedName": string, "verdict": string}.`,
    prompt: summary,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };
  const parsed = extractJsonObject(result.text);
  if (!parsed) return { error: "Invalid AI JSON response" };
  return {
    recommendedName: typeof parsed.recommendedName === "string" ? parsed.recommendedName.trim() : null,
    verdict: typeof parsed.verdict === "string" ? parsed.verdict.trim() : "",
  };
}

/** 8. Narrativa personalizada para el resumen anual (Wrapped). */
export async function generateWrappedNarrativeWithAiAction(input: {
  year: number;
  totalPlaces: number;
  visitedCount: number;
  topCity: string | null;
  topTags: string[];
  locale?: "es" | "en";
}): Promise<{ narrative?: string; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };

  const langHint = input.locale === "en" ? "English" : "Spanish";
  const result = await runTrackedAiText(guard.cfg, {
    temperature: 0.7,
    maxTokens: 240,
    system: `Write a fun, friendly 3-sentence yearly food recap in ${langHint} using only the provided stats.`,
    prompt: `Year: ${input.year}, Saved: ${input.totalPlaces}, Visited: ${input.visitedCount}, Top city: ${input.topCity ?? "N/A"}, Top tags: ${input.topTags.slice(0, 6).join(", ")}`,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };
  return { narrative: result.text.trim() };
}

/** 9. Sugerir fusiones de etiquetas duplicadas o sinónimos equivalentes. */
export async function suggestTagMergesWithAiAction(
  tagNames: string[],
  mode: "duplicates" | "synonyms" = "duplicates"
): Promise<{ groups?: Array<{ canonical: string; duplicates: string[] }>; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };
  const clean = tagNames.map((t) => t.trim()).filter(Boolean).slice(0, 120);
  if (clean.length < 2) return { groups: [] };

  const instruction =
    mode === "synonyms"
      ? 'Find DIFFERENT food tags that are semantic synonyms or translations (e.g. cookie/galleta, cheesecake/tarta de queso, japo/japones/sushi, tapas/tapeo, burger/hamburguesa). Do NOT include simple singular/plural or typo variants. Return strict JSON: {"groups": [{"canonical": string, "duplicates": string[]}]}. Use only tags from the input list.'
      : 'Find strictly near-duplicate food tags (singular/plural, accents, typos, capitalization, e.g. cafe/café, hamburguesa/hamburguesas, pizzaria/pizzeria). Do NOT group unrelated concepts or cross-language synonyms. Return strict JSON: {"groups": [{"canonical": string, "duplicates": string[]}]}. Use only tags from the input list.';

  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    temperature: 0.1,
    maxTokens: 500,
    system: instruction,
    prompt: clean.join(", "),
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };
  const parsed = extractJsonObject(result.text);
  const rawGroups = Array.isArray(parsed?.groups) ? parsed.groups : [];
  const valid = new Set(clean);
  const groups = rawGroups
    .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === "object"))
    .map((g) => ({
      canonical: typeof g.canonical === "string" ? g.canonical.trim() : "",
      duplicates: sanitizeStringArray(g.duplicates, 10, false).filter((d) => valid.has(d) && d !== g.canonical),
    }))
    .filter((g) => valid.has(g.canonical) && g.duplicates.length > 0);
  return { groups };
}

/** 10. "Plan de la noche" encadenando 2-3 sitios reales de tu mapa. */
export async function planEveningWithAiAction(input: {
  request: string;
  places: Array<{ id: string; name: string; city: string; tags: string[]; rating: number | null }>;
  locale?: "es" | "en";
}): Promise<{ stops?: Array<{ placeId: string; reason: string }>; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };
  if (input.places.length === 0) return { error: "No places" };

  const langHint = input.locale === "en" ? "English" : "Spanish";
  const validIds = new Set(input.places.map((p) => p.id));
  const catalog = input.places
    .slice(0, 50)
    .map((p) => `${p.id} | ${p.name} | ${p.city} | ${p.tags.slice(0, 4).join(",")} | ${p.rating ?? "-"}`)
    .join("\n");

  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    temperature: 0.3,
    maxTokens: 420,
    system: `Build a 2 to 3 stop food/drinks plan in ${langHint} using ONLY the provided placeId values. Return strict JSON: {"stops": [{"placeId": string, "reason": string}]}.`,
    prompt: `Request: ${input.request.trim().slice(0, 260)}\nPlaces:\n${catalog}`,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };
  const parsed = extractJsonObject(result.text);
  const rawStops = Array.isArray(parsed?.stops) ? parsed.stops : [];
  const stops = rawStops
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
    .map((s) => ({
      placeId: typeof s.placeId === "string" ? s.placeId.trim() : "",
      reason: typeof s.reason === "string" ? s.reason.trim().slice(0, 140) : "",
    }))
    .filter((s) => validIds.has(s.placeId))
    .slice(0, 3);
  return { stops };
}

/** 11. Sugerir sinónimos / variantes de búsqueda para una etiqueta (ej. cookie -> galleta, galletas). */
export async function suggestTagSynonymsWithAiAction(input: {
  tagName: string;
  existing?: string[];
  locale?: "es" | "en";
}): Promise<{ synonyms?: string[]; error?: string }> {
  const guard = await requireConfiguredAi();
  if ("error" in guard) return { error: guard.error };
  const cleanTag = input.tagName.trim().toLowerCase().replace(/^#+/, "").slice(0, 50);
  if (!cleanTag) return { synonyms: [] };

  const existing = (input.existing || [])
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 20);
  const langHint = input.locale === "en" ? "English and Spanish" : "Spanish and English";

  const result = await runTrackedAiText(guard.cfg, {
    jsonMode: true,
    temperature: 0.25,
    maxTokens: 180,
    system: `Suggest up to 8 concise, useful search synonyms, translations, singular/plural forms, or common misspellings for this food tag in ${langHint} (e.g. cookie -> galleta, galletas; cheesecake -> tarta de queso, cheescake). Exclude the tag itself. Return strict JSON: {"synonyms": string[]}.`,
    prompt: `Tag: #${cleanTag}${existing.length > 0 ? `\nAlready added: ${existing.join(", ")}` : ""}`,
  });
  if (result.error || !result.text) return { error: result.error || "AI request failed" };
  const parsed = extractJsonObject(result.text);
  const rawList = sanitizeStringArray(parsed?.synonyms, 10, true);
  const seen = new Set<string>([cleanTag, ...existing]);
  const synonyms: string[] = [];
  for (const item of rawList) {
    const clean = item.replace(/^#+/, "").trim().toLowerCase().slice(0, 50);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    synonyms.push(clean);
  }
  return { synonyms };
}
