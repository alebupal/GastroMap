"use client";

import { useMemo, useState } from "react";
import { OccasionIcon } from "@/components/ui/OccasionIcon";
import { HorizontalScroll } from "@/components/ui/HorizontalScroll";
import { DraggableSheet } from "@/components/ui/BottomSheet";
import { MOBILE_NAV_EVENTS } from "@/components/layout/MobileBottomNav";
import { useT } from "@/lib/i18n/client";
import type { PlaceWithDetails } from "@/lib/actions/places";
import type { SavedFilterItem } from "@/lib/actions/saved-filters";
import { summarizeSavedFilterCriteria } from "@/lib/saved-filter-criteria";

interface MobileFilterBarProps {
  textSearch: string;
  onTextSearchChange: (value: string) => void;
  showExtraFilters: boolean;
  onToggleExtraFilters: () => void;
  activeFiltersCount: number;
  activeMobileView: "list" | "map";
  onToggleMobileView: () => void;
  initialPlaces: PlaceWithDetails[];
  filteredPlacesCount: number;
  experienceFilter: "all" | "visited_by_me" | "untried" | "favorite" | "pending";
  onSelectExperience: (
    exp: "all" | "visited_by_me" | "untried" | "favorite" | "pending"
  ) => void;
  onlyFavorites?: boolean;
  onToggleFavorites?: () => void;
  onlyPending?: boolean;
  onTogglePending?: () => void;
  sortedOccasions: Array<{ id: string; name: string; icon: string; placesCount?: number }>;
  selectedOccasions: string[];
  onToggleOccasion: (occId: string) => void;
  onClearOccasions: () => void;
  onApplyForNow?: () => void;
  userLocation: { latitude: number; longitude: number } | null;
  isLocating: boolean;
  onToggleLocation: () => void;
  onOpenRandom: () => void;
  onOpenAssistant: () => void;
  onResetFilters: () => void;
  onOpenBulkAddToList: () => void;
  isSaveFilterOpen: boolean;
  onToggleSaveFilter: () => void;
  showPolls?: boolean;
  openPollsCount?: number;
  onOpenPolls?: () => void;
  quickNotesCount?: number;
  onOpenQuickNotes?: () => void;
  onOpenExportImport?: () => void;
  onSelectForYou?: () => void;
  aiEnabled?: boolean;
  onOpenAiFilter?: () => void;
  aiSearchMode?: boolean;
  aiSearchQuery?: string;
  aiSearchLoading?: boolean;
  onToggleAiSearchMode?: () => void;
  onAiSearchQueryChange?: (value: string) => void;
  onSubmitAiSearch?: () => void;
  savedFilters?: SavedFilterItem[];
  onApplySavedFilter?: (filter: SavedFilterItem) => void;
  onDeleteSavedFilter?: (id: string) => void;
}

export function MobileFilterBar({
  textSearch,
  onTextSearchChange,
  showExtraFilters,
  onToggleExtraFilters,
  activeFiltersCount,
  activeMobileView,
  onToggleMobileView,
  initialPlaces,
  filteredPlacesCount,
  experienceFilter,
  onSelectExperience,
  onlyFavorites = false,
  onToggleFavorites,
  onlyPending = false,
  onTogglePending,
  sortedOccasions,
  selectedOccasions,
  onToggleOccasion,
  onClearOccasions,
  onApplyForNow,
  userLocation,
  isLocating,
  onToggleLocation,
  onOpenRandom,
  onOpenAssistant,
  onResetFilters,
  onOpenBulkAddToList,
  isSaveFilterOpen,
  onToggleSaveFilter,
  showPolls = false,
  openPollsCount = 0,
  onOpenPolls,
  quickNotesCount = 0,
  onOpenQuickNotes,
  onOpenExportImport,
  onSelectForYou,
  aiEnabled = false,
  onOpenAiFilter,
  aiSearchMode = false,
  aiSearchQuery = "",
  aiSearchLoading = false,
  onToggleAiSearchMode,
  onAiSearchQueryChange,
  onSubmitAiSearch,
  savedFilters = [],
  onApplySavedFilter,
  onDeleteSavedFilter,
}: MobileFilterBarProps) {
  const { t, locale } = useT();
  const [activeSheet, setActiveSheet] = useState<"where" | "organize" | "saved" | null>(null);
  const [savedSearchQuery, setSavedSearchQuery] = useState("");

  const occasionNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const o of sortedOccasions) map[o.id] = o.name;
    return map;
  }, [sortedOccasions]);

  const enrichedSavedFilters = useMemo(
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

  const visibleSavedFilters = useMemo(() => {
    const q = savedSearchQuery.trim().toLowerCase();
    if (!q) return enrichedSavedFilters;
    return enrichedSavedFilters.filter(
      ({ filter, summary }) =>
        filter.name.toLowerCase().includes(q) || summary.toLowerCase().includes(q)
    );
  }, [enrichedSavedFilters, savedSearchQuery]);

  return (
    <section className="lg:hidden space-y-2.5">
      {/* Fila 1: Buscador píldora + botón Filtros (estándar móvil) */}
      <div className="flex items-center gap-2">
        <div
          className={`flex-1 min-w-0 flex items-center rounded-full px-3.5 py-2 shadow-xs border transition ${
            aiEnabled && aiSearchMode
              ? "bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-400/80 dark:border-indigo-500/60 ring-2 ring-indigo-500/30"
              : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 focus-within:ring-2 focus-within:ring-orange-500/40"
          }`}
        >
          <span
            className={`material-symbols-outlined text-[18px] mr-2 shrink-0 leading-none ${
              aiEnabled && aiSearchMode
                ? "text-indigo-600 dark:text-indigo-400"
                : "text-orange-600"
            }`}
          >
            {aiEnabled && aiSearchMode ? "auto_awesome" : "search"}
          </span>
          <input
            type="text"
            value={aiEnabled && aiSearchMode ? aiSearchQuery : textSearch}
            onChange={(e) => {
              if (aiEnabled && aiSearchMode) {
                onAiSearchQueryChange?.(e.target.value);
              } else {
                onTextSearchChange(e.target.value);
              }
            }}
            onKeyDown={(e) => {
              if (aiEnabled && aiSearchMode && e.key === "Enter") {
                e.preventDefault();
                onSubmitAiSearch?.();
              }
            }}
            placeholder={
              aiEnabled && aiSearchMode
                ? t("ai.search_bar_placeholder")
                : t("mobile_nav.search_placeholder")
            }
            className="w-full min-w-0 bg-transparent text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          {(aiEnabled && aiSearchMode ? aiSearchQuery : textSearch) && (
            <button
              type="button"
              onClick={() => {
                if (aiEnabled && aiSearchMode) {
                  onAiSearchQueryChange?.("");
                } else {
                  onTextSearchChange("");
                }
              }}
              className="p-1 text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
              aria-label={t("places.clear_filter")}
            >
              <span className="material-symbols-outlined text-sm leading-none">close</span>
            </button>
          )}
          {aiEnabled && aiSearchMode && aiSearchQuery.trim() && (
            <button
              type="button"
              onClick={() => onSubmitAiSearch?.()}
              disabled={aiSearchLoading}
              aria-label={t("ai.search_submit")}
              title={t("ai.search_submit")}
              className="p-1 rounded-full bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer shrink-0 mr-1 inline-flex items-center justify-center"
            >
              <span className={`material-symbols-outlined text-sm leading-none ${aiSearchLoading ? "animate-spin" : ""}`}>
                {aiSearchLoading ? "progress_activity" : "arrow_forward"}
              </span>
            </button>
          )}
          {aiEnabled && onToggleAiSearchMode && (
            <button
              type="button"
              onClick={onToggleAiSearchMode}
              aria-pressed={aiSearchMode}
              aria-label={aiSearchMode ? t("ai.search_toggle_off") : t("ai.search_toggle_on")}
              title={aiSearchMode ? t("ai.search_toggle_off") : t("ai.search_toggle_on")}
              className={`ml-1 inline-flex items-center gap-0.5 px-2 py-1 rounded-full text-[10px] font-extrabold transition shrink-0 cursor-pointer ${
                aiSearchMode
                  ? "bg-indigo-600 text-white shadow-xs shadow-indigo-600/30"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300"
              }`}
            >
              <span className="material-symbols-outlined text-[13px] leading-none">auto_awesome</span>
              <span>{t("ai.search_badge")}</span>
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleExtraFilters}
          aria-expanded={showExtraFilters}
          aria-label={t("places.more_filters").replace(/^\+\s*/, "")}
          title={t("places.more_filters").replace(/^\+\s*/, "")}
          className={`relative w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer border shadow-xs transition active:scale-95 ${
            showExtraFilters || activeFiltersCount > 0
              ? "bg-orange-600 border-orange-600 text-white shadow-orange-600/25"
              : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-orange-600 dark:text-orange-400"
          }`}
        >
          <span className="material-symbols-outlined text-[20px] leading-none">tune</span>
          {activeFiltersCount > 0 && (
            <span
              key={activeFiltersCount}
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-black inline-flex items-center justify-center leading-none shadow-xs gm-pop"
            >
              {activeFiltersCount}
            </span>
          )}
        </button>
      </div>

      {/* Fila 2: Carrusel horizontal de píldoras rápidas */}
      <HorizontalScroll edgeFade className="flex items-center gap-1.5 pb-0.5 -mx-1 px-2 cursor-grab active:cursor-grabbing">
        <button
          type="button"
          onClick={() => {
            onSelectExperience("all");
            if (onlyFavorites && onToggleFavorites) onToggleFavorites();
            if (onlyPending && onTogglePending) onTogglePending();
            onClearOccasions();
          }}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
            experienceFilter === "all" && !onlyFavorites && !onlyPending && selectedOccasions.length === 0
              ? "bg-orange-600 text-white shadow-xs"
              : "bg-[#f2f3ff] dark:bg-slate-800/80 text-slate-700 dark:text-slate-200"
          }`}
        >
          <span>{t("places.all")}</span>
          <span className="text-[11px] opacity-80 font-extrabold">
            {initialPlaces.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            onSelectExperience(experienceFilter === "untried" ? "all" : "untried")
          }
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
            experienceFilter === "untried"
              ? "bg-orange-600 text-white shadow-xs"
              : "bg-[#f2f3ff] dark:bg-slate-800/80 text-slate-700 dark:text-slate-200"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              experienceFilter === "untried" ? "bg-white" : "bg-orange-600"
            }`}
          />
          <span>{t("places.unexplored")}</span>
          <span className="text-[11px] opacity-75 font-extrabold">
            {
              initialPlaces.filter(
                (p) => p.personalStatus !== "visited" && (!p.rating || p.rating === 0)
              ).length
            }
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTogglePending
              ? onTogglePending()
              : onSelectExperience(experienceFilter === "pending" ? "all" : "pending")
          }
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
            onlyPending || experienceFilter === "pending"
              ? "bg-orange-600 text-white shadow-xs"
              : "bg-[#f2f3ff] dark:bg-slate-800/80 text-slate-700 dark:text-slate-200"
          }`}
        >
          <span
            className={`material-symbols-outlined text-[14px] leading-none ${
              onlyPending || experienceFilter === "pending" ? "text-white" : "text-orange-600 dark:text-orange-400"
            }`}
          >
            schedule
          </span>
          <span>{t("places.want_to_go")}</span>
          <span className="text-[11px] opacity-75 font-extrabold">
            {initialPlaces.filter((p) => p.personalStatus === "pending").length}
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            onToggleFavorites
              ? onToggleFavorites()
              : onSelectExperience(experienceFilter === "favorite" ? "all" : "favorite")
          }
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
            onlyFavorites || experienceFilter === "favorite"
              ? "bg-orange-600 text-white shadow-xs"
              : "bg-[#f2f3ff] dark:bg-slate-800/80 text-slate-700 dark:text-slate-200"
          }`}
        >
          <span
            className={`material-symbols-outlined text-[14px] leading-none ${
              onlyFavorites || experienceFilter === "favorite" ? "text-white" : "text-amber-500"
            }`}
          >
            star
          </span>
          <span>{t("places.favorites")}</span>
          <span className="text-[11px] opacity-75 font-extrabold">
            {initialPlaces.filter((p) => p.isFavorite).length}
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            onSelectExperience(
              experienceFilter === "visited_by_me" ? "all" : "visited_by_me"
            )
          }
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
            experienceFilter === "visited_by_me"
              ? "bg-orange-600 text-white shadow-xs"
              : "bg-[#f2f3ff] dark:bg-slate-800/80 text-slate-700 dark:text-slate-200"
          }`}
        >
          <span
            className={`material-symbols-outlined text-[14px] leading-none ${
              experienceFilter === "visited_by_me"
                ? "text-white"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            check_circle
          </span>
          <span>{t("places.visited")}</span>
          <span className="text-[11px] opacity-75 font-extrabold">
            {
              initialPlaces.filter(
                (p) =>
                  p.personalStatus === "visited" ||
                  (p.rating !== null && (p.rating ?? 0) > 0)
              ).length
            }
          </span>
        </button>

        {sortedOccasions.length > 0 && onApplyForNow && (
          <button
            type="button"
            onClick={onApplyForNow}
            title={t("places.for_now_tooltip")}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition active:scale-95 shrink-0 cursor-pointer bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/60"
          >
            <span className="material-symbols-outlined text-[14px] leading-none">schedule</span>
            <span>{t("places.for_now_btn")}</span>
          </button>
        )}

        {sortedOccasions.slice(0, 6).map((occ) => {
          const active = selectedOccasions.includes(occ.id);
          return (
            <button
              key={occ.id}
              type="button"
              onClick={() => onToggleOccasion(occ.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
                active
                  ? "bg-orange-600 text-white shadow-xs"
                  : "bg-[#f2f3ff] dark:bg-slate-800/80 text-slate-700 dark:text-slate-200"
              }`}
            >
              <OccasionIcon icon={occ.icon} msClassName="text-[14px]" />
              <span>{occ.name}</span>
              {(occ.placesCount || 0) > 0 && (
                <span className="text-[11px] opacity-75 font-extrabold">
                  {occ.placesCount}
                </span>
              )}
            </button>
          );
        })}
      </HorizontalScroll>

      {/* Fila 3: Barra fija sin scroll (3 acciones principales que siempre caben) */}
      <div className="flex items-center gap-1.5">
        {savedFilters.length > 0 && onApplySavedFilter && (
          <button
            type="button"
            onClick={() => setActiveSheet("saved")}
            aria-label={t("places.saved_filters_label")}
            title={t("places.saved_filters_label")}
            className={`flex-auto min-w-0 inline-flex items-center justify-center gap-1 px-2 py-2 rounded-full text-[11px] font-bold whitespace-nowrap transition active:scale-95 cursor-pointer border ${
              activeSheet === "saved"
                ? "bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-700/70 text-orange-700 dark:text-orange-300"
                : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            }`}
          >
            <span className="material-symbols-outlined text-[15px] leading-none text-orange-600 shrink-0">
              bookmark
            </span>
            <span className="truncate">{t("places.saved_filters_label")}</span>
            <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-black text-slate-600 dark:text-slate-300 inline-flex items-center justify-center leading-none shrink-0">
              {savedFilters.length}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleLocation}
          disabled={isLocating}
          className={`flex-auto min-w-0 inline-flex items-center justify-center gap-1 px-2 py-2 rounded-full text-[11px] font-bold whitespace-nowrap transition active:scale-95 cursor-pointer border ${
            userLocation
              ? "bg-blue-600 border-blue-600 text-white shadow-xs"
              : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-orange-600 dark:text-orange-400"
          }`}
          aria-label={t("places.near_me")}
        >
          <span className="material-symbols-outlined text-[15px] leading-none shrink-0">
            {isLocating ? "hourglass_empty" : "near_me"}
          </span>
          <span className="truncate">{isLocating ? t("places.locating") : t("places.near_me")}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSheet("where")}
          aria-label={t("where_to_go.button")}
          className="flex-auto min-w-0 inline-flex items-center justify-center gap-1 px-2 py-2 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-200 text-[11px] font-bold whitespace-nowrap transition active:scale-95 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[15px] leading-none shrink-0">
            explore
          </span>
          <span className="truncate">{t("where_to_go.button_short")}</span>
          {showPolls && openPollsCount > 0 && (
            <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-black inline-flex items-center justify-center leading-none shrink-0">
              {openPollsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSheet("organize")}
          aria-label={t("places.organize_menu")}
          title={t("places.organize_menu")}
          className="relative w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300"
        >
          <span className="material-symbols-outlined text-[17px] leading-none">
            inventory_2
          </span>
          {quickNotesCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-500 text-white text-[9px] font-black inline-flex items-center justify-center leading-none">
              {quickNotesCount}
            </span>
          )}
        </button>

        {activeFiltersCount > 0 && (
          <button
            type="button"
            onClick={onResetFilters}
            title={t("places.reset_filters")}
            aria-label={t("places.reset_filters")}
            className="w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 gm-popover-in"
          >
            <span className="material-symbols-outlined text-[16px] leading-none">filter_alt_off</span>
          </button>
        )}
      </div>

      {activeSheet && (
        <DraggableSheet
          onClose={() => setActiveSheet(null)}
          backdropClassName="fixed inset-0 z-[1190] bg-slate-950/55 backdrop-blur-xs gm-backdrop-in"
          panelClassName="fixed inset-x-0 bottom-0 z-[1200] w-full rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl p-4 pt-1 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] space-y-2.5 gm-slide-up"
          role="dialog"
          ariaModal
          ariaLabel={
            activeSheet === "where"
              ? t("where_to_go.button")
              : activeSheet === "saved"
                ? t("places.saved_filters_label")
                : t("places.organize_menu")
          }
          onClickPanel={(e) => e.stopPropagation()}
        >
            <div className="flex items-center justify-between px-1 pb-1">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {activeSheet === "where"
                  ? t("where_to_go.button")
                  : activeSheet === "saved"
                    ? t("places.saved_filters_label")
                    : t("places.organize_menu")}
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                aria-label={t("common.close")}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] leading-none">close</span>
              </button>
            </div>

            {activeSheet === "saved" ? (
              <div className="space-y-2">
                {savedFilters.length >= 4 && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                    <span className="material-symbols-outlined text-base text-slate-400 leading-none">
                      search
                    </span>
                    <input
                      type="text"
                      value={savedSearchQuery}
                      onChange={(e) => setSavedSearchQuery(e.target.value)}
                      placeholder={t("places.saved_filters_search_placeholder")}
                      className="flex-1 min-w-0 bg-transparent text-base sm:text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                    />
                    {savedSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setSavedSearchQuery("")}
                        aria-label={t("common.close")}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-sm leading-none">close</span>
                      </button>
                    )}
                  </div>
                )}
                <div className="space-y-1.5 max-h-[55dvh] overflow-y-auto">
                  {visibleSavedFilters.length === 0 ? (
                    <p className="px-3 py-6 text-center text-sm text-slate-400">
                      {t("places.saved_filters_no_matches")}
                    </p>
                  ) : (
                    visibleSavedFilters.map(({ filter: sf, summary }) => (
                      <div
                        key={sf.id}
                        className="flex items-center gap-1 rounded-2xl bg-slate-50 dark:bg-slate-800/70"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSheet(null);
                            setSavedSearchQuery("");
                            onApplySavedFilter?.(sf);
                          }}
                          title={t("places.apply_filter_tooltip")}
                          className="flex-1 min-w-0 flex items-start gap-3 p-3 text-left cursor-pointer"
                        >
                          <span className="w-9 h-9 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 inline-flex items-center justify-center shrink-0 mt-0.5">
                            <span className="material-symbols-outlined text-[18px] leading-none">
                              bookmark
                            </span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-slate-900 dark:text-white">
                              {sf.name}
                            </span>
                            <span className="block truncate text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {summary}
                            </span>
                          </span>
                        </button>
                        {onDeleteSavedFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteSavedFilter(sf.id);
                              if (savedFilters.length <= 1) setActiveSheet(null);
                            }}
                            aria-label={t("places.delete_filter_tooltip")}
                            title={t("places.delete_filter_tooltip")}
                            className="p-2.5 mr-1.5 rounded-xl text-slate-400 hover:text-rose-500 active:bg-rose-50 dark:active:bg-rose-950/40 transition cursor-pointer shrink-0"
                          >
                            <span className="material-symbols-outlined text-[18px] leading-none">
                              delete
                            </span>
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : activeSheet === "where" ? (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSheet(null);
                    onOpenAssistant();
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-left cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px] leading-none">tune</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900 dark:text-white">
                      {t("where_to_go.decide_self_title")}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {t("where_to_go.decide_self_desc")}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  disabled={filteredPlacesCount === 0}
                  onClick={() => {
                    setActiveSheet(null);
                    onOpenRandom();
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-left cursor-pointer disabled:opacity-40"
                >
                  <span className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px] leading-none">casino</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900 dark:text-white">
                      {t("where_to_go.random_title")}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {t("where_to_go.random_desc")}
                    </span>
                  </span>
                </button>

                {showPolls && onOpenPolls && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onOpenPolls();
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-left cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px] leading-none">how_to_vote</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-sm font-bold text-indigo-800 dark:text-indigo-200">
                        <span>{t("where_to_go.group_title")}</span>
                        {openPollsCount > 0 && (
                          <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-indigo-600 text-white text-[11px] font-black inline-flex items-center justify-center leading-none">
                            {openPollsCount}
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {t("where_to_go.group_desc")}
                      </span>
                    </span>
                  </button>
                )}

                {onSelectForYou && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onSelectForYou();
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-left cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px] leading-none">auto_awesome</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-slate-900 dark:text-white">
                        {t("where_to_go.for_you_title")}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {t("where_to_go.for_you_desc")}
                      </span>
                    </span>
                  </button>
                )}

                {aiEnabled && onOpenAiFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onOpenAiFilter();
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/60 text-left cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px] leading-none">magic_button</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-indigo-900 dark:text-indigo-200">
                        {t("ai.natural_filter_title")}
                      </span>
                      <span className="block text-xs text-indigo-700/80 dark:text-indigo-300/80">
                        {t("ai.natural_filter_subtitle")}
                      </span>
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {onOpenQuickNotes && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onOpenQuickNotes();
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 text-left cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-300 inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px] leading-none">sticky_note_2</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
                        <span>{t("quick_notes.menu_label")}</span>
                        {quickNotesCount > 0 && (
                          <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-amber-500 text-white text-[11px] font-black inline-flex items-center justify-center leading-none">
                            {quickNotesCount}
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {t("quick_notes.subtitle")}
                      </span>
                    </span>
                  </button>
                )}

                {filteredPlacesCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onOpenBulkAddToList();
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 text-left cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px] leading-none">playlist_add</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-indigo-900 dark:text-indigo-200">
                        {t("lists.bulk_add_view_btn")}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {t("lists.bulk_add_view_tooltip", { count: String(filteredPlacesCount) })}
                      </span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setActiveSheet(null);
                    onToggleSaveFilter();
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-left cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-xl bg-amber-100/80 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px] leading-none">bookmark</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900 dark:text-white">
                      {t("places.save_filter")}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {t("places.save_filter_tooltip")}
                    </span>
                  </span>
                </button>

                {onOpenExportImport && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onOpenExportImport();
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-left cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-xl bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px] leading-none">import_export</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-slate-900 dark:text-white">
                        {t("places.export_import")}
                      </span>
                    </span>
                  </button>
                )}
              </div>
            )}
        </DraggableSheet>
      )}
    </section>
  );
}
