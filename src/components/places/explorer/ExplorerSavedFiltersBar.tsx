"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { SavedFilterItem } from "@/lib/actions/saved-filters";
import { summarizeSavedFilterCriteria } from "@/lib/saved-filter-criteria";
import { DraggableSheet } from "@/components/ui/BottomSheet";
import { useT } from "@/lib/i18n/client";

interface ExplorerSavedFiltersBarProps {
  variant: "mobile" | "desktop";
  mode?: "all" | "trigger" | "form";
  savedFilters: SavedFilterItem[];
  occasions?: Array<{ id: string; name: string }>;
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
  mode = "all",
  savedFilters,
  occasions = [],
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
  const { t, locale } = useT();
  const isMobile = variant === "mobile";
  const showForm = mode === "all" || mode === "form";
  const showTrigger = mode === "all" || mode === "trigger";
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const occasionNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const o of occasions) map[o.id] = o.name;
    return map;
  }, [occasions]);

  const enrichedFilters = useMemo(
    () =>
      savedFilters.map((sf) => ({
        filter: sf,
        summary: summarizeSavedFilterCriteria(sf.criteria, {
          locale: locale === "en" ? "en" : "es",
          occasionNamesById,
        }),
      })),
    [savedFilters, locale, occasionNamesById]
  );

  const visibleFilters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return enrichedFilters;
    return enrichedFilters.filter(
      ({ filter, summary }) =>
        filter.name.toLowerCase().includes(q) || summary.toLowerCase().includes(q)
    );
  }, [enrichedFilters, searchQuery]);

  const showSearch = savedFilters.length >= 4;

  useEffect(() => {
    if (!isOpen) setSearchQuery("");
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || isMobile) return;
    function handleMouseDown(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isMobile]);

  useEffect(() => {
    if (savedFilters.length === 0 && isOpen) {
      setIsOpen(false);
    }
  }, [savedFilters.length, isOpen]);

  function handleSelectFilter(sf: SavedFilterItem) {
    onApplyFilter(sf);
    setIsOpen(false);
  }

  return (
    <>
      {showForm && isSaveFilterOpen && (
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
            placeholder={t("places.saved_filters_placeholder")}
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
            aria-label={t("common.close")}
          >
            <span className="material-symbols-outlined text-base leading-none">close</span>
          </button>
        </form>
      )}

      {showTrigger && savedFilters.length > 0 && (
        <div
          ref={isMobile ? undefined : dropdownRef}
          className={
            isMobile
              ? "lg:hidden flex items-center py-0.5"
              : `relative inline-flex items-center shrink-0 ${
                  showDivider ? "border-b border-slate-100 dark:border-slate-800/60 pb-2 w-full" : ""
                }`
          }
        >
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            className={`inline-flex items-center gap-1.5 rounded-full border font-semibold transition cursor-pointer shrink-0 ${
              isMobile ? "px-3 py-1.5 text-xs" : "px-3 py-1.5 text-xs"
            } ${
              isOpen
                ? "bg-orange-50 dark:bg-orange-950/30 border-orange-300 dark:border-orange-700/70 text-orange-700 dark:text-orange-300"
                : "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:border-orange-300 hover:text-orange-600 dark:hover:text-orange-400"
            }`}
          >
            <span className="material-symbols-outlined text-sm text-orange-600 leading-none">
              bookmark
            </span>
            <span>{t("places.saved_filters_label")}</span>
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
              {savedFilters.length}
            </span>
            <span
              className={`material-symbols-outlined text-sm leading-none transition-transform ${
                isOpen ? "rotate-180" : ""
              }`}
            >
              expand_more
            </span>
          </button>

          {!isMobile && isOpen && (
            <div
              role="menu"
              aria-label={t("places.saved_filters_label")}
              className={`absolute ${
                mode === "trigger" ? "right-0" : "left-0"
              } top-full mt-1.5 z-40 w-80 max-h-96 flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-xl py-1.5 gm-popover-in`}
            >
              <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
                {t("places.saved_filters_label")}
              </div>
              {showSearch && (
                <div className="px-2.5 pb-1.5 shrink-0">
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                    <span className="material-symbols-outlined text-sm text-slate-400 leading-none">
                      search
                    </span>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t("places.saved_filters_search_placeholder")}
                      autoFocus
                      className="flex-1 min-w-0 bg-transparent text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label={t("common.close")}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="flex-1 overflow-y-auto flex flex-col">
                {visibleFilters.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-slate-400">
                    {t("places.saved_filters_no_matches")}
                  </p>
                ) : (
                  visibleFilters.map(({ filter: sf, summary }) => (
                    <div
                      key={sf.id}
                      className="group flex items-start gap-1 px-2 py-0.5 hover:bg-orange-50/70 dark:hover:bg-slate-800/80 transition"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectFilter(sf)}
                        title={t("places.apply_filter_tooltip")}
                        className="flex-1 min-w-0 flex items-start gap-2 px-1.5 py-1.5 text-left cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-sm text-slate-400 group-hover:text-orange-500 shrink-0 leading-none mt-0.5">
                          bookmark
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover:text-orange-600 dark:group-hover:text-orange-400">
                            {sf.name}
                          </span>
                          <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {summary}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFilter(sf.id)}
                        aria-label={t("places.delete_filter_tooltip")}
                        title={t("places.delete_filter_tooltip")}
                        className="p-1.5 mt-0.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer shrink-0"
                      >
                        <span className="material-symbols-outlined text-[15px] leading-none">
                          delete
                        </span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {isMobile && isOpen && (
            <DraggableSheet
              onClose={() => setIsOpen(false)}
              role="dialog"
              ariaModal={true}
              ariaLabel={t("places.saved_filters_label")}
              panelClassName="fixed inset-x-0 bottom-0 z-[1200] sm:hidden rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl pb-[max(env(safe-area-inset-bottom),1rem)] max-h-[75dvh] flex flex-col gm-sheet-in"
            >
              <div className="flex items-center justify-between px-4 pb-3 border-b border-slate-100 dark:border-slate-800/80 shrink-0">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                  <span className="material-symbols-outlined text-base text-orange-600 leading-none">
                    bookmark
                  </span>
                  <span>{t("places.saved_filters_label")}</span>
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {savedFilters.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label={t("common.close")}
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg leading-none">close</span>
                </button>
              </div>
              {showSearch && (
                <div className="px-3 pt-2.5 shrink-0">
                  <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                    <span className="material-symbols-outlined text-base text-slate-400 leading-none">
                      search
                    </span>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t("places.saved_filters_search_placeholder")}
                      className="flex-1 min-w-0 bg-transparent text-base sm:text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}
              <div className="flex-1 overflow-y-auto px-2 py-2 flex flex-col gap-1">
                {visibleFilters.length === 0 ? (
                  <p className="px-3 py-6 text-center text-sm text-slate-400">
                    {t("places.saved_filters_no_matches")}
                  </p>
                ) : (
                  visibleFilters.map(({ filter: sf, summary }) => (
                    <div
                      key={sf.id}
                      className="flex items-center gap-1 rounded-xl hover:bg-orange-50/70 dark:hover:bg-slate-800/70 transition"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectFilter(sf)}
                        title={t("places.apply_filter_tooltip")}
                        className="flex-1 min-w-0 flex items-start gap-2.5 px-3 py-2.5 text-left active:text-orange-600 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px] text-orange-500/80 shrink-0 leading-none mt-0.5">
                          bookmark
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {sf.name}
                          </span>
                          <span className="block truncate text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {summary}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFilter(sf.id)}
                        aria-label={t("places.delete_filter_tooltip")}
                        title={t("places.delete_filter_tooltip")}
                        className="p-2.5 mr-1 rounded-xl text-slate-400 hover:text-rose-500 active:bg-rose-50 dark:active:bg-rose-950/40 transition cursor-pointer shrink-0"
                      >
                        <span className="material-symbols-outlined text-[18px] leading-none">
                          delete
                        </span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </DraggableSheet>
          )}
        </div>
      )}
    </>
  );
}
