"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";

interface QuickGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type GuideTab = "basics" | "saving" | "ai";

export function QuickGuideModal({ isOpen, onClose }: QuickGuideModalProps) {
  const { t } = useT();
  const [tab, setTab] = useState<GuideTab>("basics");
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const cardsByTab: Record<
    GuideTab,
    Array<{ icon: string; color: string; title: string; desc: string }>
  > = {
    basics: [
      {
        icon: "workspaces",
        color:
          "bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 border-orange-200/70 dark:border-orange-900/50",
        title: t("help.guide_spaces_title"),
        desc: t("help.guide_spaces_desc"),
      },
      {
        icon: "explore",
        color:
          "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-200/70 dark:border-amber-900/50",
        title: t("help.guide_decide_title"),
        desc: t("help.guide_decide_desc"),
      },
      {
        icon: "map",
        color:
          "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border-indigo-200/70 dark:border-indigo-900/50",
        title: t("help.guide_map_title"),
        desc: t("help.guide_map_desc"),
      },
      {
        icon: "bookmarks",
        color:
          "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-900/50",
        title: t("help.guide_lists_title"),
        desc: t("help.guide_lists_desc"),
      },
    ],
    saving: [
      {
        icon: "link",
        color:
          "bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 border-orange-200/70 dark:border-orange-900/50",
        title: t("help.guide_save_links_title"),
        desc: t("help.guide_save_links_desc"),
      },
      {
        icon: "search",
        color:
          "bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 border-sky-200/70 dark:border-sky-900/50",
        title: t("help.guide_save_photon_title"),
        desc: t("help.guide_save_photon_desc"),
      },
      {
        icon: "edit_note",
        color:
          "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-200/70 dark:border-amber-900/50",
        title: t("help.guide_save_quick_title"),
        desc: t("help.guide_save_quick_desc"),
      },
      {
        icon: "tune",
        color:
          "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-900/50",
        title: t("help.guide_save_filters_title"),
        desc: t("help.guide_save_filters_desc"),
      },
    ],
    ai: [
      {
        icon: "auto_awesome",
        color:
          "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border-indigo-200/70 dark:border-indigo-900/50",
        title: t("help.guide_ai_search_title"),
        desc: t("help.guide_ai_search_desc"),
      },
      {
        icon: "magic_button",
        color:
          "bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 border-violet-200/70 dark:border-violet-900/50",
        title: t("help.guide_ai_enrich_title"),
        desc: t("help.guide_ai_enrich_desc"),
      },
      {
        icon: "forum",
        color:
          "bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 border-sky-200/70 dark:border-sky-900/50",
        title: t("help.guide_ai_notes_title"),
        desc: t("help.guide_ai_notes_desc"),
      },
      {
        icon: "monitoring",
        color:
          "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-900/50",
        title: t("help.guide_ai_setup_title"),
        desc: t("help.guide_ai_setup_desc"),
      },
    ],
  };

  const tabs: Array<{ id: GuideTab; icon: string; label: string }> = [
    { id: "basics", icon: "menu_book", label: t("help.guide_tab_basics") },
    { id: "saving", icon: "add_location_alt", label: t("help.guide_tab_saving") },
    { id: "ai", icon: "auto_awesome", label: t("help.guide_tab_ai") },
  ];

  const cards = cardsByTab[tab];

  return (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 z-[1150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-sm gm-backdrop-in text-left"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 flex flex-col max-h-[92dvh] overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />

        <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/60 dark:border-orange-900/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-xl leading-none">help</span>
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-slate-100 truncate">
                {t("help.guide_title")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 sm:truncate">
                {t("help.guide_subtitle")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label={t("common.close")}
          >
            <span className="material-symbols-outlined text-lg leading-none">close</span>
          </button>
        </div>

        {/* Pestañas por sección */}
        <div className="px-4 sm:px-6 pt-3 shrink-0">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80">
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] sm:text-xs font-extrabold transition cursor-pointer truncate ${
                    active
                      ? item.id === "ai"
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px] leading-none shrink-0">
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-3 overflow-y-auto overscroll-contain flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {cards.map((c) => (
              <div
                key={c.title}
                className="p-3.5 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${c.color}`}
                  >
                    <span className="material-symbols-outlined text-base leading-none">
                      {c.icon}
                    </span>
                  </div>
                  <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                    {c.title}
                  </h4>
                </div>
                <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {c.desc}
                </p>
              </div>
            ))}
          </div>

          <div
            className={`p-3 rounded-2xl border flex items-start gap-2 text-[11.5px] ${
              tab === "ai"
                ? "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/70 dark:border-indigo-900/50 text-indigo-900 dark:text-indigo-200"
                : "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/70 dark:border-amber-900/50 text-amber-900 dark:text-amber-200"
            }`}
          >
            <span
              className={`material-symbols-outlined text-base shrink-0 mt-0.5 leading-none ${
                tab === "ai" ? "text-indigo-600 dark:text-indigo-400" : "text-amber-600"
              }`}
            >
              {tab === "ai" ? "info" : "lock"}
            </span>
            <span>
              {tab === "ai" ? t("help.guide_ai_note") : t("help.guide_privacy_tip")}
            </span>
          </div>
        </div>

        <div className="px-5 sm:px-6 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs transition cursor-pointer"
          >
            {t("spaces.onboarding_dismiss")}
          </button>
        </div>
      </div>
    </div>
  );
}
