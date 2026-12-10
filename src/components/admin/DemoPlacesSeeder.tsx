"use client";

import { useState, useEffect } from "react";
import {
  seedDemoPlacesAction,
  deleteDemoPlacesAction,
  configureDemoAutoResetAction,
  runDemoResetNowAction,
} from "@/lib/actions/seed";
import type { DemoAutoResetConfig, DemoAutoResetScope } from "@/lib/demo-auto-reset";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";

interface DemoPlacesSeederProps {
  totalPlacesCount?: number;
  totalOccasionsCount?: number;
  totalTagsCount?: number;
  initialAutoResetConfig?: DemoAutoResetConfig;
}

const DEFAULT_AUTO_CONFIG: DemoAutoResetConfig = {
  enabled: false,
  intervalMinutes: 60,
  scope: "demo_only",
  lastResetAt: null,
  nextResetAt: null,
  envLocked: false,
  hasPinLock: false,
  locked: false,
};

const INTERVAL_PRESETS: Array<{ minutes: number; key: string }> = [
  { minutes: 30, key: "admin_demo.auto_interval_30m" },
  { minutes: 60, key: "admin_demo.auto_interval_1h" },
  { minutes: 180, key: "admin_demo.auto_interval_3h" },
  { minutes: 360, key: "admin_demo.auto_interval_6h" },
  { minutes: 1440, key: "admin_demo.auto_interval_24h" },
];

export function DemoPlacesSeeder({
  totalPlacesCount = 0,
  totalOccasionsCount = 0,
  totalTagsCount = 0,
  initialAutoResetConfig,
}: DemoPlacesSeederProps) {
  const { t, locale } = useT();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [autoConfig, setAutoConfig] = useState<DemoAutoResetConfig>(
    initialAutoResetConfig ?? DEFAULT_AUTO_CONFIG
  );
  const [intervalMinutes, setIntervalMinutes] = useState<number>(
    initialAutoResetConfig?.intervalMinutes ?? 60
  );
  const [scope, setScope] = useState<DemoAutoResetScope>(
    initialAutoResetConfig?.scope ?? "demo_only"
  );
  const [autoLoading, setAutoLoading] = useState(false);
  const [newLockPin, setNewLockPin] = useState("");
  const [currentPinInput, setCurrentPinInput] = useState("");

  useEffect(() => {
    if (initialAutoResetConfig) {
      setAutoConfig(initialAutoResetConfig);
      setIntervalMinutes(initialAutoResetConfig.intervalMinutes);
      setScope(initialAutoResetConfig.scope);
    }
  }, [initialAutoResetConfig]);

  const formatDateTime = (iso: string | null) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(locale === "en" ? "en-GB" : "es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  async function handleSeed() {
    if (!confirm(t("admin_demo.confirm_seed"))) {
      return;
    }

    setLoading(true);
    setMessage(null);

    const res = await seedDemoPlacesAction();
    setLoading(false);

    if (res.error) {
      setMessage(`❌ ${res.error}`);
    } else {
      setMessage(`✓ ${t("admin_demo.success")}`);
      setTimeout(() => {
        window.location.reload();
      }, 1200);
    }
  }

  async function handleDeleteDemo() {
    if (autoConfig.envLocked) {
      toast(t("admin_demo.lock_env_blocked_toast"), { kind: "error" });
      return;
    }
    if (autoConfig.hasPinLock && !currentPinInput.trim()) {
      toast(t("admin_demo.lock_pin_required_toast"), { kind: "error" });
      return;
    }
    if (!confirm(t("admin_demo.delete_confirm"))) {
      return;
    }

    setLoading(true);
    setMessage(null);

    const res = await deleteDemoPlacesAction(currentPinInput || null);
    setLoading(false);

    if (res.error) {
      setMessage(`❌ ${res.error}`);
      toast(res.error, { kind: "error" });
    } else {
      setMessage(t("admin_demo.delete_success", { count: res.count ?? 0 }));
      setTimeout(() => {
        window.location.reload();
      }, 1200);
    }
  }

  async function handleEnableAutoDemo() {
    if (autoConfig.envLocked) {
      toast(t("admin_demo.lock_env_blocked_toast"), { kind: "error" });
      return;
    }
    const cleanNewPin = newLockPin.trim();
    if (cleanNewPin.length > 0 && cleanNewPin.length < 4) {
      toast(t("admin_demo.lock_pin_min_toast"), { kind: "error" });
      return;
    }

    const confirmKey =
      scope === "full_instance"
        ? "admin_demo.auto_confirm_enable_full"
        : "admin_demo.auto_confirm_enable_demo";
    if (!confirm(t(confirmKey))) {
      return;
    }

    setAutoLoading(true);
    const res = await configureDemoAutoResetAction({
      enabled: true,
      intervalMinutes,
      scope,
      resetNow: true,
      lockPin: currentPinInput || null,
      newLockPin: cleanNewPin || null,
    });
    setAutoLoading(false);

    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    if (res.config) setAutoConfig(res.config);
    setNewLockPin("");
    setCurrentPinInput("");
    toast(t("admin_demo.auto_enabled_toast"), { kind: "success" });
    setTimeout(() => {
      window.location.reload();
    }, 1200);
  }

  async function handleSaveAutoConfig() {
    if (autoConfig.envLocked) {
      toast(t("admin_demo.lock_env_blocked_toast"), { kind: "error" });
      return;
    }
    if (autoConfig.hasPinLock && !currentPinInput.trim()) {
      toast(t("admin_demo.lock_pin_required_toast"), { kind: "error" });
      return;
    }
    const cleanNewPin = newLockPin.trim();
    if (cleanNewPin.length > 0 && cleanNewPin.length < 4) {
      toast(t("admin_demo.lock_pin_min_toast"), { kind: "error" });
      return;
    }

    if (scope === "full_instance" && autoConfig.scope !== "full_instance") {
      if (!confirm(t("admin_demo.auto_confirm_enable_full"))) {
        return;
      }
    }

    setAutoLoading(true);
    const res = await configureDemoAutoResetAction({
      enabled: true,
      intervalMinutes,
      scope,
      resetNow: false,
      lockPin: currentPinInput || null,
      newLockPin: cleanNewPin || null,
    });
    setAutoLoading(false);

    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    if (res.config) setAutoConfig(res.config);
    setNewLockPin("");
    setCurrentPinInput("");
    toast(t("admin_demo.auto_saved_toast"), { kind: "success" });
  }

  async function handleRemoveLockPin() {
    if (autoConfig.envLocked || !autoConfig.hasPinLock) return;
    if (!currentPinInput.trim()) {
      toast(t("admin_demo.lock_pin_required_toast"), { kind: "error" });
      return;
    }

    setAutoLoading(true);
    const res = await configureDemoAutoResetAction({
      enabled: true,
      intervalMinutes,
      scope,
      resetNow: false,
      lockPin: currentPinInput,
      removeLockPin: true,
    });
    setAutoLoading(false);

    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    if (res.config) setAutoConfig(res.config);
    setCurrentPinInput("");
    toast(t("admin_demo.lock_removed_toast"), { kind: "success" });
  }

  async function handleResetDemoNow() {
    if (!confirm(t("admin_demo.auto_confirm_reset_now"))) {
      return;
    }

    setAutoLoading(true);
    const res = await runDemoResetNowAction();
    setAutoLoading(false);

    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    if (res.config) setAutoConfig(res.config);
    toast(t("admin_demo.auto_reset_now_toast"), { kind: "success" });
    setTimeout(() => {
      window.location.reload();
    }, 1200);
  }

  async function handleDisableAutoDemo() {
    if (autoConfig.envLocked) {
      toast(t("admin_demo.lock_env_blocked_toast"), { kind: "error" });
      return;
    }
    if (autoConfig.hasPinLock && !currentPinInput.trim()) {
      toast(t("admin_demo.lock_pin_required_toast"), { kind: "error" });
      return;
    }

    setAutoLoading(true);
    const res = await configureDemoAutoResetAction({
      enabled: false,
      intervalMinutes,
      scope,
      lockPin: currentPinInput || null,
    });
    setAutoLoading(false);

    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    if (res.config) setAutoConfig(res.config);
    setCurrentPinInput("");
    toast(t("admin_demo.auto_disabled_toast"), { kind: "success" });
  }

  return (
    <div className="space-y-6 text-left">
      {/* Cabecera estilo Stitch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
            <span className="material-symbols-outlined text-sm leading-none">science</span>
            Catálogo &amp; Ambientes de Prueba
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
            {t("ui.demo_data_title")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Población rápida y reseteo de datos de catálogo para pruebas de desarrollo, geolocalización e indexado culinario.
          </p>
        </div>

        <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0 self-start sm:self-auto">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          Base de Datos: Sincronizada
        </span>
      </div>

      {/* Tarjeta principal del generador */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-2xl">eco</span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                {t("admin_demo.title")}
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                Semilla Demo
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
              {t("admin_demo.desc")}
            </p>
            {message && (
              <p className="mt-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {message}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleSeed}
            disabled={loading || autoLoading}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-full bg-emerald-700 hover:bg-emerald-800 text-white transition active:scale-95 cursor-pointer disabled:opacity-50 shadow-sm"
          >
            <span className="material-symbols-outlined text-base leading-none">download</span>
            <span>{loading ? t("admin_demo.seeding") : t("admin_demo.seed_btn")}</span>
          </button>

          <button
            type="button"
            onClick={handleDeleteDemo}
            disabled={loading || autoLoading || autoConfig.envLocked}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-full bg-rose-700 hover:bg-rose-800 text-white transition active:scale-95 cursor-pointer disabled:opacity-50 shadow-sm"
            title={
              autoConfig.envLocked
                ? t("admin_demo.lock_env_blocked_toast")
                : t("admin_demo.delete_title")
            }
          >
            <span className="material-symbols-outlined text-base leading-none">delete</span>
            <span>{t("admin_demo.delete_btn")}</span>
          </button>
        </div>
      </div>

      {/* Demo con reinicio automático (Sandbox programado) */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/70 dark:border-orange-900/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-2xl">autorenew</span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  {t("admin_demo.auto_title")}
                </h3>
                {autoConfig.enabled ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {t("admin_demo.auto_badge_active")}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-bold">
                    {t("admin_demo.auto_badge_inactive")}
                  </span>
                )}
                {autoConfig.envLocked && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 text-[10px] font-bold">
                    <span className="material-symbols-outlined text-xs leading-none">lock</span>
                    {t("admin_demo.lock_env_badge")}
                  </span>
                )}
                {!autoConfig.envLocked && autoConfig.hasPinLock && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                    <span className="material-symbols-outlined text-xs leading-none">key</span>
                    {t("admin_demo.lock_pin_badge")}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
                {t("admin_demo.auto_desc")}
              </p>
            </div>
          </div>
        </div>

        {/* Selector de frecuencia */}
        <div className="space-y-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t("admin_demo.auto_interval_label")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {INTERVAL_PRESETS.map((preset) => {
              const selected = intervalMinutes === preset.minutes;
              return (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => setIntervalMinutes(preset.minutes)}
                  disabled={autoLoading || autoConfig.envLocked}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                    selected
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs"
                      : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700"
                  }`}
                >
                  {t(preset.key)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selector de alcance */}
        <div className="space-y-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t("admin_demo.auto_scope_label")}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setScope("demo_only")}
              disabled={autoLoading || autoConfig.envLocked}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 ${
                scope === "demo_only"
                  ? "bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-500 ring-1 ring-emerald-500/40"
                  : "bg-[#f8f9ff] dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-slate-100">
                <span className="material-symbols-outlined text-base text-emerald-600 leading-none">
                  shield
                </span>
                <span>{t("admin_demo.auto_scope_demo_title")}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                {t("admin_demo.auto_scope_demo_desc")}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setScope("full_instance")}
              disabled={autoLoading || autoConfig.envLocked}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 ${
                scope === "full_instance"
                  ? "bg-amber-50/80 dark:bg-amber-950/35 border-amber-500 ring-1 ring-amber-500/40"
                  : "bg-[#f8f9ff] dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-slate-100">
                <span className="material-symbols-outlined text-base text-amber-600 leading-none">
                  warning
                </span>
                <span>{t("admin_demo.auto_scope_full_title")}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                {t("admin_demo.auto_scope_full_desc")}
              </p>
            </button>
          </div>
        </div>

        {/* Protección frente a modificaciones desde la UI */}
        {autoConfig.envLocked ? (
          <div className="p-3.5 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 flex items-start gap-3">
            <span className="material-symbols-outlined text-lg text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5">
              shield_lock
            </span>
            <div className="space-y-1 text-xs">
              <p className="font-extrabold text-indigo-950 dark:text-indigo-100">
                {t("admin_demo.lock_env_title")}
              </p>
              <p className="text-[11px] text-indigo-900/80 dark:text-indigo-200/80 leading-relaxed">
                {t("admin_demo.lock_env_desc")}
              </p>
            </div>
          </div>
        ) : autoConfig.hasPinLock ? (
          <div className="p-3.5 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <span className="material-symbols-outlined text-lg text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                lock
              </span>
              <div>
                <p className="text-xs font-extrabold text-amber-950 dark:text-amber-100">
                  {t("admin_demo.lock_pin_active_title")}
                </p>
                <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 leading-snug mt-0.5">
                  {t("admin_demo.lock_pin_active_desc")}
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="password"
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value)}
                autoComplete="off"
                placeholder={t("admin_demo.lock_pin_verify_placeholder")}
                className="flex-1 px-3 py-2 rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
              <button
                type="button"
                onClick={handleRemoveLockPin}
                disabled={autoLoading || loading}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 hover:bg-amber-100/60 dark:hover:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-xs font-bold transition cursor-pointer disabled:opacity-50 shrink-0"
              >
                <span className="material-symbols-outlined text-sm leading-none">lock_open</span>
                <span>{t("admin_demo.lock_remove_btn")}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#f8f9ff] dark:bg-slate-800/40 space-y-2">
            <div className="flex items-start gap-2.5">
              <span className="material-symbols-outlined text-lg text-slate-500 dark:text-slate-400 shrink-0 mt-0.5">
                enhanced_encryption
              </span>
              <div>
                <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  {t("admin_demo.lock_pin_setup_title")}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                  {t("admin_demo.lock_pin_setup_desc")}
                </p>
              </div>
            </div>
            <input
              type="password"
              value={newLockPin}
              onChange={(e) => setNewLockPin(e.target.value)}
              autoComplete="new-password"
              placeholder={t("admin_demo.lock_pin_new_placeholder")}
              className="w-full sm:max-w-sm px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
            />
          </div>
        )}

        {/* Estado temporal + acciones */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            <span>
              <strong className="text-slate-700 dark:text-slate-200">
                {t("admin_demo.auto_last_reset")}:
              </strong>{" "}
              {formatDateTime(autoConfig.lastResetAt)}
            </span>
            {autoConfig.enabled && (
              <span>
                <strong className="text-orange-600 dark:text-orange-400">
                  {t("admin_demo.auto_next_reset")}:
                </strong>{" "}
                {formatDateTime(autoConfig.nextResetAt)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!autoConfig.enabled ? (
              <button
                type="button"
                onClick={handleEnableAutoDemo}
                disabled={autoLoading || loading || autoConfig.envLocked}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-full bg-orange-600 hover:bg-orange-700 text-white transition active:scale-95 cursor-pointer disabled:opacity-50 shadow-sm"
              >
                <span className="material-symbols-outlined text-base leading-none">play_arrow</span>
                <span>{t("admin_demo.auto_enable_btn")}</span>
              </button>
            ) : (
              <>
                {!autoConfig.envLocked && (
                  <button
                    type="button"
                    onClick={handleSaveAutoConfig}
                    disabled={autoLoading || loading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">save</span>
                    <span>{t("admin_demo.auto_save_btn")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetDemoNow}
                  disabled={autoLoading || loading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full bg-orange-600 hover:bg-orange-700 text-white transition cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-sm leading-none">restart_alt</span>
                  <span>{t("admin_demo.auto_reset_now_btn")}</span>
                </button>
                {!autoConfig.envLocked && (
                  <button
                    type="button"
                    onClick={handleDisableAutoDemo}
                    disabled={autoLoading || loading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">pause</span>
                    <span>{t("admin_demo.auto_disable_btn")}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Información del paquete y validación */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Paquete Pre-configurado
              </span>
              <h4 className="text-base font-extrabold text-slate-900 dark:text-slate-100 mt-0.5">
                {t("admin_demo.pack_title")}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t("admin_demo.pack_desc")}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold shrink-0">
              GeoJSON + Metadata
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
              <span className="material-symbols-outlined text-sm text-orange-600">restaurant</span>
              {totalPlacesCount} Sitios en catálogo
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
              <span className="material-symbols-outlined text-sm text-amber-600">category</span>
              {totalOccasionsCount} Planes / Categorías
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
              <span className="material-symbols-outlined text-sm text-emerald-600">sell</span>
              {totalTagsCount} Etiquetas
            </span>
          </div>
        </div>

        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-3">
          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
            <span className="material-symbols-outlined text-sm text-emerald-600">verified</span>
            Integridad de Datos
          </span>
          <h4 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Validación de Coordenadas
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Todos los puntos de interés cuentan con GeoPoint WGS84 verificado en PostGIS para navegación GPS, búsqueda por proximidad y soporte offline en la PWA.
          </p>
        </div>
      </div>
    </div>
  );
}
