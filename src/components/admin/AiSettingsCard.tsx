"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import {
  getAdminAiSettingsAction,
  getAdminAiUsageAction,
  listAdminAiModelsAction,
  resetAdminAiUsageAction,
  saveAdminAiSettingsAction,
  testAdminAiConnectionAction,
  testAdminSearxngAction,
  type AiUsageStats,
} from "@/lib/actions/ai";
import { AI_DEFAULT_MODELS, type AiProvider, type AiWebSearchMode } from "@/lib/ai/config";
import { CustomSelect } from "@/components/ui/CustomSelect";

const AI_PROVIDER_GUIDES: Record<
  Exclude<AiProvider, "disabled">,
  { descKey: string; url: string; urlLabel: string }
> = {
  gemini: {
    descKey: "admin_ai.guide_gemini",
    url: "https://aistudio.google.com/apikey",
    urlLabel: "aistudio.google.com/apikey",
  },
  groq: {
    descKey: "admin_ai.guide_groq",
    url: "https://console.groq.com/keys",
    urlLabel: "console.groq.com/keys",
  },
  openrouter: {
    descKey: "admin_ai.guide_openrouter",
    url: "https://openrouter.ai/keys",
    urlLabel: "openrouter.ai/keys",
  },
  claude: {
    descKey: "admin_ai.guide_claude",
    url: "https://console.anthropic.com/settings/keys",
    urlLabel: "console.anthropic.com",
  },
  openai: {
    descKey: "admin_ai.guide_openai",
    url: "https://platform.openai.com/api-keys",
    urlLabel: "platform.openai.com/api-keys",
  },
  ollama: {
    descKey: "admin_ai.guide_ollama",
    url: "https://ollama.com/download",
    urlLabel: "ollama.com/download",
  },
};

export function AiSettingsCard() {
  const { t } = useT();
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [provider, setProvider] = useState<AiProvider>("disabled");
  const [savedProvider, setSavedProvider] = useState<AiProvider>("disabled");
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [hasApiKey, setHasApiKey] = useState(false);
  const [maskedApiKey, setMaskedApiKey] = useState<string | null>(null);
  const [source, setSource] = useState<"db" | "env" | "none">("none");
  const [webSearchMode, setWebSearchMode] = useState<AiWebSearchMode>("off");
  const [searxngUrl, setSearxngUrl] = useState("");
  const [testingSearxng, setTestingSearxng] = useState(false);
  const [usage, setUsage] = useState<AiUsageStats | null>(null);
  const [resettingUsage, setResettingUsage] = useState(false);

  async function loadSettings() {
    setLoading(true);
    const [res, usageRes] = await Promise.all([
      getAdminAiSettingsAction(),
      getAdminAiUsageAction(),
    ]);
    if (res.settings) {
      setProvider(res.settings.provider);
      setSavedProvider(res.settings.provider);
      setModel(res.settings.model);
      setBaseUrl(res.settings.baseUrl);
      setHasApiKey(res.settings.hasApiKey);
      setMaskedApiKey(res.settings.maskedApiKey);
      setWebSearchMode(res.settings.webSearchMode ?? (res.settings.webSearchEnabled ? "gemini" : "off"));
      setSearxngUrl(res.settings.searxngUrl ?? "");
      setSource(res.settings.source);
    }
    if (usageRes.usage) {
      setUsage(usageRes.usage);
    }
    setLoading(false);
  }

  async function handleResetUsage() {
    if (resettingUsage) return;
    setResettingUsage(true);
    const res = await resetAdminAiUsageAction();
    setResettingUsage(false);
    if (res.usage) {
      setUsage(res.usage);
      toast(t("admin_ai.usage_reset_ok"), { kind: "success" });
    } else if (res.error) {
      toast(res.error, { kind: "error" });
    }
  }

  function formatUsd(val: number): string {
    if (val <= 0) return t("admin_ai.usage_free_badge");
    if (val < 0.01) return "< $0.01";
    return `$${val.toFixed(4)}`;
  }

  function formatTokens(val: number): string {
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
    if (val >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
    return String(val);
  }

  useEffect(() => {
    void loadSettings();
  }, []);

  useEffect(() => {
    if (!expanded || loading || provider === "disabled") return;
    const canAutoLoad =
      provider === "openrouter" ||
      (provider === savedProvider && (hasApiKey || (provider === "ollama" && Boolean(baseUrl.trim()))));
    if (!canAutoLoad) return;

    let active = true;
    setLoadingModels(true);
    listAdminAiModelsAction({
      provider,
      baseUrl: baseUrl.trim() || undefined,
    })
      .then((res) => {
        if (!active || res.error || !res.models || res.models.length === 0) return;
        setAvailableModels(res.models);
        setModel((prev) => (prev.trim() && res.models!.includes(prev.trim()) ? prev : res.models![0]));
      })
      .catch(() => {
        /* Silencioso en carga automática */
      })
      .finally(() => {
        if (active) setLoadingModels(false);
      });

    return () => {
      active = false;
    };
  }, [expanded, loading, provider, savedProvider, hasApiKey, baseUrl]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const res = await saveAdminAiSettingsAction({
      provider,
      model: model.trim(),
      baseUrl: baseUrl.trim(),
      apiKey: apiKey.trim() || undefined,
      webSearchMode,
      searxngUrl: searxngUrl.trim(),
    });
    setSaving(false);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    setApiKey("");
    toast(t("admin_ai.saved_toast"), { kind: "success" });
    await loadSettings();
  }

  async function handleClearKey() {
    if (saving) return;
    setSaving(true);
    const res = await saveAdminAiSettingsAction({
      provider,
      model: model.trim(),
      baseUrl: baseUrl.trim(),
      clearApiKey: true,
    });
    setSaving(false);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    toast(t("admin_ai.key_cleared_toast"), { kind: "success" });
    await loadSettings();
  }

  async function handleTestConnection() {
    if (testing || provider === "disabled") return;
    setTesting(true);
    const res = await testAdminAiConnectionAction({
      provider,
      model: model.trim() || undefined,
      baseUrl: baseUrl.trim() || undefined,
      apiKey: apiKey.trim() || undefined,
    });
    setTesting(false);
    if (res.error || !res.ok) {
      toast(res.error || t("admin_ai.test_error"), { kind: "error" });
      return;
    }
    toast(t("admin_ai.test_ok", { ms: String(res.latencyMs ?? 0) }), { kind: "success" });
  }

  async function handleRefreshModels() {
    if (loadingModels || provider === "disabled") return;
    setLoadingModels(true);
    const res = await listAdminAiModelsAction({
      provider,
      baseUrl: baseUrl.trim() || undefined,
      apiKey: apiKey.trim() || undefined,
    });
    setLoadingModels(false);
    if (res.error || !res.models || res.models.length === 0) {
      toast(res.error || t("admin_ai.models_error"), { kind: "error" });
      return;
    }
    setAvailableModels(res.models);
    if (!model.trim() || !res.models.includes(model.trim())) {
      setModel(res.models[0]);
    }
    toast(t("admin_ai.models_loaded", { count: String(res.models.length) }), { kind: "success" });
  }

  return (
    <div className="rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-[#f8f9ff] dark:bg-slate-950/60 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl">auto_awesome</span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t("admin_ai.title")}
              </h3>
              {source !== "none" && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                  {source === "env" ? t("admin_ai.source_env") : t("admin_ai.source_db")}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("admin_ai.subtitle")}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-indigo-400 transition cursor-pointer shrink-0 whitespace-nowrap"
        >
          <span>{expanded ? t("common.close") : t("admin_ai.manage_btn")}</span>
        </button>
      </div>

      {expanded && (
        <form onSubmit={handleSave} className="mt-4 pt-4 border-t border-slate-200/70 dark:border-slate-800 space-y-4">
          {loading ? (
            <p className="text-xs text-slate-400">{t("common.loading")}</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>{t("admin_ai.provider_label")}</span>
                <CustomSelect<AiProvider>
                  value={provider}
                  fullWidth
                  align="left"
                  ariaLabel={t("admin_ai.provider_label")}
                  onChange={(next) => {
                    setProvider(next);
                    setAvailableModels([]);
                    if (next !== "disabled") {
                      setModel(AI_DEFAULT_MODELS[next]);
                    }
                    if (next === "gemini") {
                      setWebSearchMode((prev) => (prev === "off" ? "gemini" : prev));
                    } else {
                      setWebSearchMode((prev) => (prev === "gemini" ? "off" : prev));
                    }
                  }}
                  options={[
                    { value: "disabled", label: t("admin_ai.provider_disabled") },
                    { value: "gemini", label: "Google Gemini" },
                    { value: "groq", label: "Groq" },
                    { value: "openrouter", label: "OpenRouter" },
                    { value: "claude", label: "Anthropic Claude" },
                    { value: "openai", label: "OpenAI" },
                    { value: "ollama", label: "Ollama" },
                  ]}
                  buttonClassName="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 justify-between"
                />
              </div>

              {provider !== "disabled" && (
                <div className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <span>{t("admin_ai.model_label")}</span>
                    <button
                      type="button"
                      disabled={loadingModels}
                      onClick={handleRefreshModels}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      <span className={`material-symbols-outlined text-[13px] leading-none ${loadingModels ? "animate-spin" : ""}`}>
                        refresh
                      </span>
                      <span>{t("admin_ai.load_models_btn")}</span>
                    </button>
                  </div>
                  {availableModels.length > 0 ? (
                    <CustomSelect
                      value={model}
                      fullWidth
                      align="left"
                      ariaLabel={t("admin_ai.model_label")}
                      onChange={(next) => setModel(next)}
                      options={availableModels.map((id) => ({ value: id, label: id }))}
                      buttonClassName="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 justify-between"
                    />
                  ) : (
                    <input
                      type="text"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder={AI_DEFAULT_MODELS[provider]}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
                    />
                  )}
                </div>
              )}

              {provider !== "disabled" && (
                <div className="sm:col-span-2 rounded-xl border border-indigo-200/70 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-3.5 py-2.5 text-[11px] text-indigo-900 dark:text-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>{t(AI_PROVIDER_GUIDES[provider].descKey)}</span>
                  <a
                    href={AI_PROVIDER_GUIDES[provider].url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-300 hover:underline shrink-0"
                  >
                    <span>{AI_PROVIDER_GUIDES[provider].urlLabel}</span>
                    <span className="material-symbols-outlined text-[13px] leading-none">open_in_new</span>
                  </a>
                </div>
              )}

              {(provider === "ollama" || provider === "openai") && (
                <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300 sm:col-span-2">
                  <span>{t("admin_ai.base_url_label")}</span>
                  <input
                    type="url"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder={
                      provider === "ollama"
                        ? "http://192.168.1.10:11434/v1"
                        : "https://api.openai.com/v1"
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
                  />
                </label>
              )}

              {provider !== "disabled" && (
                <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <span>{t("admin_ai.api_key_label")}</span>
                    {hasApiKey && provider === savedProvider && (
                      <button
                        type="button"
                        onClick={handleClearKey}
                        className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                      >
                        {t("admin_ai.clear_key_btn")}
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    autoComplete="off"
                    placeholder={
                      maskedApiKey && provider === savedProvider
                        ? `${t("admin_ai.key_configured")}: ${maskedApiKey}`
                        : t("admin_ai.api_key_placeholder")
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
                  />
                </label>
              )}

              {provider !== "disabled" && (
                <div className="sm:col-span-2 rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/35 px-3 py-2.5 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <span className="text-[11px] font-bold text-indigo-800 dark:text-indigo-200">
                      {t("admin_ai.web_search_mode_label")}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: "off", label: t("admin_ai.web_search_mode_off") },
                          ...(provider === "gemini"
                            ? [{ id: "gemini", label: t("admin_ai.web_search_mode_gemini") }]
                            : []),
                          { id: "searxng", label: t("admin_ai.web_search_mode_searxng") },
                        ] as Array<{ id: AiWebSearchMode; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setWebSearchMode(opt.id);
                            if (opt.id === "searxng" && !searxngUrl.trim()) {
                              setSearxngUrl("http://searxng:8080");
                            }
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                            webSearchMode === opt.id
                              ? "bg-indigo-600 text-white"
                              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {webSearchMode === "gemini" && provider === "gemini" && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t("admin_ai.web_search_desc")}
                    </p>
                  )}
                  {webSearchMode === "searxng" && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="url"
                          value={searxngUrl}
                          onChange={(e) => setSearxngUrl(e.target.value)}
                          placeholder="http://searxng:8080"
                          className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          disabled={testingSearxng}
                          onClick={async () => {
                            setTestingSearxng(true);
                            const res = await testAdminSearxngAction(searxngUrl || "http://searxng:8080");
                            setTestingSearxng(false);
                            if (res.ok) {
                              toast(
                                t("admin_ai.searxng_test_ok").replace("{count}", String(res.count ?? 0)),
                                { kind: "success" }
                              );
                            } else {
                              toast(
                                `${t("admin_ai.searxng_test_error")} (${res.error})`,
                                { kind: "error" }
                              );
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 disabled:opacity-50 transition cursor-pointer shrink-0"
                        >
                          <span className="material-symbols-outlined text-[14px] leading-none">
                            {testingSearxng ? "progress_activity" : "wifi_tethering"}
                          </span>
                          <span>{t("admin_ai.searxng_test_btn")}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {t("admin_ai.searxng_hint")}{" "}
                        <code className="px-1 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-[10px]">
                          docker compose --profile websearch up -d
                        </code>
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {usage && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  <span className="material-symbols-outlined text-[16px] text-indigo-600 dark:text-indigo-400 leading-none">
                    monitoring
                  </span>
                  <span>{t("admin_ai.usage_title")}</span>
                </div>
                <button
                  type="button"
                  disabled={resettingUsage || usage.totalRequests === 0}
                  onClick={() => void handleResetUsage()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-rose-400 hover:text-rose-600 disabled:opacity-40 transition cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[13px] leading-none">restart_alt</span>
                  <span>{t("admin_ai.usage_reset_btn")}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2 space-y-0.5">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t("admin_ai.usage_month_label").replace("{month}", usage.monthKey)}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {formatUsd(usage.monthEstimatedUsd)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t("admin_ai.usage_requests").replace("{count}", String(usage.monthRequests))} ·{" "}
                    {t("admin_ai.usage_tokens")
                      .replace("{input}", formatTokens(usage.monthInputTokens))
                      .replace("{output}", formatTokens(usage.monthOutputTokens))}
                  </div>
                </div>
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2 space-y-0.5">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t("admin_ai.usage_total_label")}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {formatUsd(usage.totalEstimatedUsd)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t("admin_ai.usage_requests").replace("{count}", String(usage.totalRequests))} ·{" "}
                    {t("admin_ai.usage_tokens")
                      .replace("{input}", formatTokens(usage.totalInputTokens))
                      .replace("{output}", formatTokens(usage.totalOutputTokens))}
                  </div>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                {t("admin_ai.usage_disclaimer")}
              </p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t("admin_ai.security_note")}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {provider !== "disabled" && (
                <button
                  type="button"
                  disabled={loading || saving || testing}
                  onClick={handleTestConnection}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px] leading-none">
                    {testing ? "progress_activity" : "wifi_tethering"}
                  </span>
                  <span>{testing ? t("common.loading") : t("admin_ai.test_btn")}</span>
                </button>
              )}
              <button
                type="submit"
                disabled={loading || saving}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px] leading-none">save</span>
                <span>{saving ? t("common.saving") : t("common.save")}</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
