"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";
import {
  parseNaturalFilterWithAiAction,
  type NaturalFilterAiResult,
} from "@/lib/actions/ai";

interface AiNaturalFilterModalProps {
  availableCities: string[];
  availableTags: string[];
  onClose: () => void;
  onApplyFilter: (result: NaturalFilterAiResult) => void;
}

export function AiNaturalFilterModal({
  availableCities,
  availableTags,
  onClose,
  onApplyFilter,
}: AiNaturalFilterModalProps) {
  const { t } = useT();
  const { toast } = useToast();
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const sheet = useSwipeToClose(onClose);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = prompt.trim();
    if (!clean || loading) return;
    setLoading(true);
    const res = await parseNaturalFilterWithAiAction({
      prompt: clean,
      availableCities,
      availableTags,
    });
    setLoading(false);
    if (res.error || !res.filter) {
      toast(res.error || t("ai.natural_filter_error"), { kind: "error" });
      return;
    }
    onApplyFilter(res.filter);
    onClose();
  }

  return (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 z-[1200] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 backdrop-blur-xs gm-backdrop-in"
      onClick={onClose}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        role="dialog"
        aria-modal="true"
        aria-label={t("ai.natural_filter_title")}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl p-5 pt-2 sm:pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4 gm-slide-up sm:gm-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <SheetHandle {...sheet.handleHandlers} />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px] leading-none">auto_awesome</span>
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {t("ai.natural_filter_title")}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t("ai.natural_filter_subtitle")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px] leading-none">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            maxLength={300}
            autoFocus
            placeholder={t("ai.natural_filter_placeholder")}
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 resize-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-full text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition"
            >
              <span className="material-symbols-outlined text-[16px] leading-none">
                {loading ? "progress_activity" : "auto_awesome"}
              </span>
              <span>{loading ? t("common.loading") : t("ai.natural_filter_apply")}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
