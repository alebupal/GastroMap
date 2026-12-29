"use client";

import { useT } from "@/lib/i18n/client";

interface ExplorerMoreMenuProps {
  isOpen: boolean;
  workspaceMode: "group" | "personal" | "all";
  openPollsCount: number;
  quickNotesCount: number;
  filteredPlacesCount: number;
  onToggle: () => void;
  onClose: () => void;
  onOpenRandom: () => void;
  onOpenPolls: () => void;
  onOpenQuickNotes: () => void;
  onOpenExportImport: () => void;
}

export function ExplorerMoreMenu({
  isOpen,
  workspaceMode,
  openPollsCount,
  quickNotesCount,
  filteredPlacesCount,
  onToggle,
  onClose,
  onOpenRandom,
  onOpenPolls,
  onOpenQuickNotes,
  onOpenExportImport,
}: ExplorerMoreMenuProps) {
  const { t } = useT();

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="relative flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
        title={t("places.more_filters")}
      >
        <span className="material-symbols-outlined text-base leading-none">more_horiz</span>
        {workspaceMode !== "personal" && openPollsCount > 0 && (
          <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-black inline-flex items-center justify-center leading-none">
            {openPollsCount}
          </span>
        )}
      </button>
      {isOpen && (
        <>
          <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-[900]" />
          <div className="absolute right-0 top-full mt-1.5 w-52 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-[910] p-1.5 space-y-0.5 text-xs gm-popover-in">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRandom();
              }}
              disabled={filteredPlacesCount === 0}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-amber-500 text-base leading-none">
                casino
              </span>
              <span>{t("places.roulette")}</span>
            </button>

            {workspaceMode !== "personal" && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPolls();
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 font-semibold transition cursor-pointer text-left"
              >
                <span className="flex items-center gap-2.5">
                  <span>🗳️</span>
                  <span>{t("polls.short_button")}</span>
                </span>
                {openPollsCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-black inline-flex items-center justify-center leading-none">
                    {openPollsCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQuickNotes();
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/50 font-semibold transition cursor-pointer text-left"
            >
              <span className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-amber-500 text-base leading-none">
                  sticky_note_2
                </span>
                <span>{t("quick_notes.menu_label")}</span>
              </span>
              {quickNotesCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-black inline-flex items-center justify-center leading-none">
                  {quickNotesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenExportImport();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left"
            >
              <span className="material-symbols-outlined text-slate-500 text-base leading-none">
                import_export
              </span>
              <span>{t("places.export_import")}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
