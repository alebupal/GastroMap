"use client";

import { useT } from "@/lib/i18n/client";

interface WhereToGoMenuProps {
  isOpen: boolean;
  workspaceMode: "group" | "personal" | "all";
  openPollsCount: number;
  filteredPlacesCount: number;
  aiEnabled?: boolean;
  onToggle: () => void;
  onClose: () => void;
  onOpenAssistant: () => void;
  onOpenRandom: () => void;
  onOpenPolls: () => void;
  onSelectForYou: () => void;
  onOpenAiFilter?: () => void;
}

export function WhereToGoMenu({
  isOpen,
  workspaceMode,
  openPollsCount,
  filteredPlacesCount,
  aiEnabled = false,
  onToggle,
  onClose,
  onOpenAssistant,
  onOpenRandom,
  onOpenPolls,
  onSelectForYou,
  onOpenAiFilter,
}: WhereToGoMenuProps) {
  const { t } = useT();

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/70 text-indigo-700 dark:text-indigo-200 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition cursor-pointer whitespace-nowrap"
      >
        <span className="material-symbols-outlined text-[16px] leading-none">explore</span>
        <span>{t("where_to_go.button")}</span>
        {workspaceMode !== "personal" && openPollsCount > 0 && (
          <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-black inline-flex items-center justify-center leading-none">
            {openPollsCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-[900]" />
          <div className="absolute right-0 top-full mt-1.5 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-[910] p-1.5 space-y-0.5 text-xs gm-popover-in">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAssistant();
              }}
              className="w-full flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-orange-500 text-lg leading-none mt-0.5 shrink-0">
                tune
              </span>
              <span className="min-w-0">
                <span className="block font-bold text-slate-800 dark:text-slate-100">
                  {t("where_to_go.decide_self_title")}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {t("where_to_go.decide_self_desc")}
                </span>
              </span>
            </button>

            <button
              type="button"
              disabled={filteredPlacesCount === 0}
              onClick={() => {
                onClose();
                onOpenRandom();
              }}
              className="w-full flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-amber-500 text-lg leading-none mt-0.5 shrink-0">
                casino
              </span>
              <span className="min-w-0">
                <span className="block font-bold text-slate-800 dark:text-slate-100">
                  {t("where_to_go.random_title")}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {t("where_to_go.random_desc")}
                </span>
              </span>
            </button>

            {workspaceMode !== "personal" && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPolls();
                }}
                className="w-full flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition cursor-pointer"
              >
                <span className="material-symbols-outlined text-indigo-500 text-lg leading-none mt-0.5 shrink-0">
                  how_to_vote
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2 font-bold text-indigo-700 dark:text-indigo-200">
                    <span>{t("where_to_go.group_title")}</span>
                    {openPollsCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-black inline-flex items-center justify-center leading-none">
                        {openPollsCount}
                      </span>
                    )}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {t("where_to_go.group_desc")}
                  </span>
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectForYou();
              }}
              className="w-full flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-emerald-500 text-lg leading-none mt-0.5 shrink-0">
                auto_awesome
              </span>
              <span className="min-w-0">
                <span className="block font-bold text-slate-800 dark:text-slate-100">
                  {t("where_to_go.for_you_title")}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {t("where_to_go.for_you_desc")}
                </span>
              </span>
            </button>

            {aiEnabled && onOpenAiFilter && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAiFilter();
                }}
                className="w-full flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/60 transition cursor-pointer mt-1 border border-indigo-200/60 dark:border-indigo-800/50"
              >
                <span className="material-symbols-outlined text-indigo-600 dark:text-indigo-300 text-lg leading-none mt-0.5 shrink-0">
                  magic_button
                </span>
                <span className="min-w-0">
                  <span className="block font-bold text-indigo-800 dark:text-indigo-200">
                    {t("ai.natural_filter_title")}
                  </span>
                  <span className="block text-[11px] text-indigo-600/80 dark:text-indigo-300/80">
                    {t("ai.natural_filter_subtitle")}
                  </span>
                </span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
