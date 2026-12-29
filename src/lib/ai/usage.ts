import type { AiProvider } from "@/lib/ai/config";

export const AI_USAGE_SETTING_KEY = "ai_usage_stats_json";

export interface AiUsageTokens {
  inputTokens: number;
  outputTokens: number;
}

export interface AiUsageStats {
  monthKey: string;
  monthRequests: number;
  monthInputTokens: number;
  monthOutputTokens: number;
  monthEstimatedUsd: number;
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalEstimatedUsd: number;
  lastProvider: AiProvider | null;
  lastModel: string | null;
  lastUsedAt: string | null;
}

export function getCurrentMonthKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function emptyAiUsageStats(date: Date = new Date()): AiUsageStats {
  return {
    monthKey: getCurrentMonthKey(date),
    monthRequests: 0,
    monthInputTokens: 0,
    monthOutputTokens: 0,
    monthEstimatedUsd: 0,
    totalRequests: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalEstimatedUsd: 0,
    lastProvider: null,
    lastModel: null,
    lastUsedAt: null,
  };
}

/**
 * Tarifas orientativas (USD por 1M de tokens de entrada/salida) para estimar gasto.
 * No descuenta tiers gratuitos (Gemini AI Studio / Groq) ni descuentos por caché.
 */
export function estimateAiCostUsd(
  provider: AiProvider,
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const m = model.toLowerCase();
  if (provider === "disabled" || provider === "ollama" || m.includes(":free")) {
    return 0;
  }

  let inPerM = 0;
  let outPerM = 0;

  if (provider === "gemini") {
    if (m.includes("pro")) {
      inPerM = 1.25;
      outPerM = 10.0;
    } else {
      // flash-lite / flash
      inPerM = 0.1;
      outPerM = 0.4;
    }
  } else if (provider === "claude") {
    if (m.includes("opus")) {
      inPerM = 15.0;
      outPerM = 75.0;
    } else if (m.includes("sonnet")) {
      inPerM = 3.0;
      outPerM = 15.0;
    } else {
      // haiku
      inPerM = 0.8;
      outPerM = 4.0;
    }
  } else if (provider === "openai") {
    if (m.includes("nano") || m.includes("mini")) {
      inPerM = 0.15;
      outPerM = 0.6;
    } else {
      inPerM = 2.5;
      outPerM = 10.0;
    }
  } else if (provider === "groq") {
    inPerM = 0.05;
    outPerM = 0.08;
  } else if (provider === "openrouter") {
    inPerM = 0.3;
    outPerM = 1.0;
  }

  const safeIn = Math.max(0, Number.isFinite(inputTokens) ? inputTokens : 0);
  const safeOut = Math.max(0, Number.isFinite(outputTokens) ? outputTokens : 0);
  return (safeIn / 1_000_000) * inPerM + (safeOut / 1_000_000) * outPerM;
}

function safeCount(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
}

function safeMoney(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function parseAiUsageStats(
  raw: string | null | undefined,
  now: Date = new Date()
): AiUsageStats {
  const currentMonth = getCurrentMonthKey(now);
  if (!raw) return emptyAiUsageStats(now);

  try {
    const parsed = JSON.parse(raw) as Partial<AiUsageStats>;
    const sameMonth = parsed.monthKey === currentMonth;
    const validProvider =
      parsed.lastProvider === "gemini" ||
      parsed.lastProvider === "claude" ||
      parsed.lastProvider === "openai" ||
      parsed.lastProvider === "groq" ||
      parsed.lastProvider === "openrouter" ||
      parsed.lastProvider === "ollama"
        ? parsed.lastProvider
        : null;

    return {
      monthKey: currentMonth,
      monthRequests: sameMonth ? safeCount(parsed.monthRequests) : 0,
      monthInputTokens: sameMonth ? safeCount(parsed.monthInputTokens) : 0,
      monthOutputTokens: sameMonth ? safeCount(parsed.monthOutputTokens) : 0,
      monthEstimatedUsd: sameMonth ? safeMoney(parsed.monthEstimatedUsd) : 0,
      totalRequests: safeCount(parsed.totalRequests),
      totalInputTokens: safeCount(parsed.totalInputTokens),
      totalOutputTokens: safeCount(parsed.totalOutputTokens),
      totalEstimatedUsd: safeMoney(parsed.totalEstimatedUsd),
      lastProvider: validProvider,
      lastModel: typeof parsed.lastModel === "string" ? parsed.lastModel.slice(0, 120) : null,
      lastUsedAt: typeof parsed.lastUsedAt === "string" ? parsed.lastUsedAt : null,
    };
  } catch {
    return emptyAiUsageStats(now);
  }
}

export function applyAiUsage(
  stats: AiUsageStats,
  provider: AiProvider,
  model: string,
  usage: AiUsageTokens,
  now: Date = new Date()
): AiUsageStats {
  const currentMonth = getCurrentMonthKey(now);
  const sameMonth = stats.monthKey === currentMonth;
  const inTok = safeCount(usage.inputTokens);
  const outTok = safeCount(usage.outputTokens);
  const cost = estimateAiCostUsd(provider, model, inTok, outTok);

  return {
    monthKey: currentMonth,
    monthRequests: (sameMonth ? stats.monthRequests : 0) + 1,
    monthInputTokens: (sameMonth ? stats.monthInputTokens : 0) + inTok,
    monthOutputTokens: (sameMonth ? stats.monthOutputTokens : 0) + outTok,
    monthEstimatedUsd: (sameMonth ? stats.monthEstimatedUsd : 0) + cost,
    totalRequests: stats.totalRequests + 1,
    totalInputTokens: stats.totalInputTokens + inTok,
    totalOutputTokens: stats.totalOutputTokens + outTok,
    totalEstimatedUsd: stats.totalEstimatedUsd + cost,
    lastProvider: provider,
    lastModel: model.slice(0, 120),
    lastUsedAt: now.toISOString(),
  };
}
