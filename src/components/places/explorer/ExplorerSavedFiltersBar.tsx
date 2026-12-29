"use client";

import type { FormEvent } from "react";
import type { SavedFilterItem } from "@/lib/actions/saved-filters";
import { useT } from "@/lib/i18n/client";

interface ExplorerSavedFiltersBarProps {
  variant: "mobile" | "desktop";
  savedFilters: SavedFilterItem[];
  isSaveFilterOpen: boolean;
  newFilterName: string;
  savingFilter: boolean;
  showDivider?: boolean;
  onFilterNameChange: (name: string) => void;
  onSaveFilter: (e: FormEvent) => void;
  onCloseSaveForm: () => void;
  onApplyFilter: (filter: SavedFilterItem) => void;
  onDeleteFilter: (id: string) => void;
}

export function ExplorerSavedFiltersBar({
  variant,
  savedFilters,
  isSaveFilterOpen,
  newFilterName,
  savingFilter,
  showDivider = false,
  onFilterNameChange,
  onSaveFilter,
  onCloseSaveForm,
  onApplyFilter,
  onDeleteFilter,
}: ExplorerSavedFiltersBarProps) {
  const { t } = useT();
  const isMobile = variant === "mobile";

  return (
    <>
      {isSaveFilterOpen && (
        <form
          onSubmit={onSaveFilter}
          className={
            isMobile
              ? "lg:hidden flex items-center gap-2 p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs animate-in fade-in duration-150"
              : "flex items-center gap-2 pt-1 border-b border-slate-100 dark:border-slate-800/60 pb-2 animate-in fade-in duration-150"
          }
        >
          <input
            type="text"
            value={newFilterName}
            onChange={(e) => onFilterNameChange(e.target.value)}
            placeholder="Ej. Tapear sin estrenar, Citas baratas..."
            autoFocus
            className={`flex-1 ${
              isMobile ? "min-w-0 text-base sm:text-xs" : "text-xs"
            } px-3 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none`}
          />
          <button
            type="submit"
            disabled={savingFilter || newFilterName.trim().length < 2}
            className="px-3 py-1.5 rounded-full bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs transition cursor-pointer disabled:opacity-40 shrink-0"
          >
            {savingFilter ? "..." : t("common.save")}
          </button>
          <button
            type="button"
            onClick={onCloseSaveForm}
            className={
              isMobile
                ? "p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
                : "px-2 py-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
            }
            aria-label={isMobile ? t("common.close") : undefined}
          >
            {isMobile ? (
              <span className="material-symbols-outlined text-base leading-none">close</span>
            ) : (
              "✕"
            )}
          </button>
        </form>
      )}

      {savedFilters.length > 0 && (
        <div
          className={
            isMobile
              ? "lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
              : `flex items-center gap-1.5 overflow-x-auto no-scrollbar ${
                  showDivider ? "border-b border-slate-100 dark:border-slate-800/60 pb-2" : ""
                }`
          }
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 shrink-0">
            <span className="material-symbols-outlined text-sm text-orange-600 leading-none">
              bookmark
            </span>
            {!isMobile && <span>Mis filtros:</span>}
          </span>
          {savedFilters.map((sf) => (
            <div
              key={sf.id}
              className={
                isMobile
                  ? "inline-flex items-center rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-[11px] shadow-2xs shrink-0 overflow-hidden"
                  : "inline-flex items-center rounded-full bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 text-[11px] shrink-0 overflow-hidden"
              }
            >
              <button
                type="button"
                onClick={() => onApplyFilter(sf)}
                className={
                  isMobile
                    ? "px-2.5 py-1 font-semibold text-slate-700 dark:text-slate-200 hover:text-orange-600 transition cursor-pointer"
                    : "px-2.5 py-0.5 font-semibold text-slate-700 dark:text-slate-200 hover:text-orange-600 transition cursor-pointer"
                }
                title={t("places.apply_filter_tooltip")}
              >
                {sf.name}
              </button>
              <button
                type="button"
                onClick={() => onDeleteFilter(sf.id)}
                className={
                  isMobile
                    ? "pr-2.5 pl-1 py-1 text-slate-400 hover:text-rose-500 transition cursor-pointer text-[11px]"
                    : "pr-2 pl-0.5 py-0.5 text-slate-400 hover:text-red-500 transition cursor-pointer text-[10px]"
                }
                aria-label={isMobile ? t("places.delete_filter_tooltip") : undefined}
                title={t("places.delete_filter_tooltip")}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
