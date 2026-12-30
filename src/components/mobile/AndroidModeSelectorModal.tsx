"use client";

import { useState } from "react";
import { useAppMode } from "@/lib/app-mode";
import { normalizeServerUrl } from "@/lib/app-capabilities";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";

interface AndroidModeSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AndroidModeSelectorModal({
  isOpen,
  onClose,
}: AndroidModeSelectorModalProps) {
  const { t } = useT();
  const { toast } = useToast();
  const { mode, serverUrl, setMode, setServerUrl } = useAppMode();
  const [urlInput, setUrlInput] = useState(serverUrl ?? "");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });

  if (!isOpen) return null;

  async function handleConnectServer(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = normalizeServerUrl(urlInput);
    if (!normalized) {
      setError(t("android_mode.invalid_url"));
      return;
    }
    setChecking(true);
    try {
      const res = await fetch(`${normalized}/api/health`, { method: "GET" });
      if (!res.ok) {
        setError(t("android_mode.server_unreachable"));
        return;
      }
      setServerUrl(normalized);
      setMode("server");
      toast(t("android_mode.connected_toast", { url: normalized }), { kind: "success" });
      onClose();
    } catch {
      setError(t("android_mode.server_unreachable"));
    } finally {
      setChecking(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[1250] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("android_mode.title")}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <SheetHandle {...sheet.handleHandlers} />
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {t("android_mode.title")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("android_mode.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg leading-none">close</span>
          </button>
        </div>

        <div className="p-5 space-y-4">
          <button
            type="button"
            onClick={() => {
              setMode("local");
              onClose();
            }}
            className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
              mode === "local"
                ? "border-orange-500 bg-orange-50/70 dark:bg-orange-950/30"
                : "border-slate-200 dark:border-slate-800 hover:border-orange-300"
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
              <span className="material-symbols-outlined text-orange-600 text-lg leading-none">
                smartphone
              </span>
              <span>{t("android_mode.local_title")}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t("android_mode.local_desc")}
            </p>
          </button>

          <form
            onSubmit={handleConnectServer}
            className={`p-4 rounded-2xl border space-y-3 ${
              mode === "server"
                ? "border-orange-500 bg-orange-50/40 dark:bg-orange-950/20"
                : "border-slate-200 dark:border-slate-800"
            }`}
          >
            <div>
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                <span className="material-symbols-outlined text-orange-600 text-lg leading-none">
                  dns
                </span>
                <span>{t("android_mode.server_title")}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t("android_mode.server_desc")}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {t("android_mode.server_url_label")}
              </label>
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={t("android_mode.server_url_placeholder")}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
            </div>

            {error && (
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>
            )}

            <button
              type="submit"
              disabled={checking}
              className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-bold text-xs transition cursor-pointer"
            >
              {checking ? t("android_mode.connecting") : t("android_mode.test_and_connect")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
