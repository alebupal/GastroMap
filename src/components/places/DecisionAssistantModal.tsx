"use client";

import { useState, useEffect, useMemo } from "react";
import { useT } from "@/lib/i18n/client";
import { useAppMode } from "@/lib/app-mode";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";
import { OccasionIcon } from "@/components/ui/OccasionIcon";
import { MultiSearchableSelect, type MultiSelectOption } from "@/components/ui/MultiSearchableSelect";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { HelpTip } from "@/components/ui/HelpTip";
import { normalizeSearchText } from "@/lib/search";
import {
  getMyListsAction,
  getListItemsAction,
  type UserPlaceListSummary,
} from "@/lib/actions/lists";

interface DecisionAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  occasions: Array<{ id: string; name: string; icon: string; placesCount?: number }>;
  selectedOccasions: string[];
  onSelectOccasions: (occs: string[]) => void;
  tags?: Array<{ id: string; name: string; placesCount: number; synonyms?: string[] }>;
  selectedTags?: string[];
  onSelectTags?: (tags: string[]) => void;
  dishes?: Array<{ normalizedName: string; name: string; placesCount: number }>;
  selectedDishes?: string[];
  onSelectDishes?: (dishes: string[]) => void;
  onlyWithDishes?: boolean;
  withDishesCount?: number;
  onToggleWithDishes?: (val: boolean) => void;
  selectedPrice: string | null;
  onSelectPrice: (price: string | null) => void;
  experienceFilter: "all" | "visited_by_me" | "untried" | "favorite" | "pending";
  onSelectExperience: (exp: "all" | "visited_by_me" | "untried" | "favorite" | "pending") => void;
  onlyFavorites?: boolean;
  onToggleFavorites?: (val: boolean) => void;
  onlyPending?: boolean;
  onTogglePending?: (val: boolean) => void;
  nearMeActive: boolean;
  onToggleNearMe: () => void;
  radiusKm: number;
  onChangeRadius: (km: number) => void;
  countries?: MultiSelectOption[];
  selectedCountries?: string[];
  onSelectCountries?: (countries: string[]) => void;
  cities?: MultiSelectOption[];
  selectedCities?: string[];
  onSelectCities?: (cities: string[]) => void;
  towns?: MultiSelectOption[];
  selectedTowns?: string[];
  onSelectTowns?: (towns: string[]) => void;
  minRating?: number | null;
  onSelectMinRating?: (rating: number | null) => void;
  minComments?: number | null;
  onSelectMinComments?: (count: number | null) => void;
  friendOptions?: MultiSelectOption[];
  selectedFriendIds?: string[];
  onSelectFriends?: (ids: string[]) => void;
  friendsFilterMode?:
    | "untried_or_pending"
    | "pending_all"
    | "pending_any"
    | "pending_any_even_visited"
    | "favorites_any"
    | "favorites_all"
    | "favorite_for_new"
    | "rated_high_any"
    | "discover_for_some"
    | "visited_all"
    | "added_by_group";
  onChangeFriendsFilterMode?: (
    mode:
      | "untried_or_pending"
      | "pending_all"
      | "pending_any"
      | "pending_any_even_visited"
      | "favorites_any"
      | "favorites_all"
      | "favorite_for_new"
      | "rated_high_any"
      | "discover_for_some"
      | "visited_all"
      | "added_by_group"
  ) => void;
  includeMeWithFriends?: boolean;
  onToggleIncludeMeWithFriends?: (val: boolean) => void;
  onlyAddedByMe?: boolean;
  onToggleAddedByMe?: (val: boolean) => void;
  onlyGroupUntried?: boolean;
  onToggleGroupUntried?: (val: boolean) => void;
  onlyGroupGems?: boolean;
  groupGemsCount?: number;
  onToggleGroupGems?: (val: boolean) => void;
  spaces?: Array<{ id: string; name: string; icon?: string }>;
  selectedSpaceIds?: string[];
  onToggleSpace?: (spaceId: string) => void;
  showClosedPlaces?: boolean;
  closedPlacesCount?: number;
  onToggleShowClosed?: (val: boolean) => void;
  activeListFilter?: { id: string; name: string; icon: string; placeIds: string[] } | null;
  onSelectListFilter?: (
    list: { id: string; name: string; icon: string; placeIds: string[] } | null
  ) => void;
  matchingCount?: number;
  onReset: () => void;
}

export function DecisionAssistantModal({
  isOpen,
  onClose,
  occasions,
  selectedOccasions,
  onSelectOccasions,
  tags = [],
  selectedTags = [],
  onSelectTags,
  dishes = [],
  selectedDishes = [],
  onSelectDishes,
  onlyWithDishes = false,
  withDishesCount = 0,
  onToggleWithDishes,
  selectedPrice,
  onSelectPrice,
  experienceFilter,
  onSelectExperience,
  onlyFavorites = false,
  onToggleFavorites,
  onlyPending = false,
  onTogglePending,
  nearMeActive,
  onToggleNearMe,
  radiusKm,
  onChangeRadius,
  countries = [],
  selectedCountries = [],
  onSelectCountries,
  cities = [],
  selectedCities = [],
  onSelectCities,
  towns = [],
  selectedTowns = [],
  onSelectTowns,
  minRating = null,
  onSelectMinRating,
  minComments = null,
  onSelectMinComments,
  friendOptions = [],
  selectedFriendIds = [],
  onSelectFriends,
  friendsFilterMode = "untried_or_pending",
  onChangeFriendsFilterMode,
  includeMeWithFriends = true,
  onToggleIncludeMeWithFriends,
  onlyAddedByMe = false,
  onToggleAddedByMe,
  onlyGroupUntried = false,
  onToggleGroupUntried,
  onlyGroupGems = false,
  groupGemsCount = 0,
  onToggleGroupGems,
  spaces = [],
  selectedSpaceIds = [],
  onToggleSpace,
  showClosedPlaces = false,
  closedPlacesCount = 0,
  onToggleShowClosed,
  activeListFilter = null,
  onSelectListFilter,
  matchingCount,
  onReset,
}: DecisionAssistantModalProps) {
  const { t } = useT();
  const { canUseGroups } = useAppMode();
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });
  const [tagQuery, setTagQuery] = useState("");
  const [showAllTags, setShowAllTags] = useState(false);
  const [dishQuery, setDishQuery] = useState("");
  const [showAllDishes, setShowAllDishes] = useState(false);
  const [availableLists, setAvailableLists] = useState<UserPlaceListSummary[]>([]);
  const [selectingListId, setSelectingListId] = useState<string | null>(null);
  const [listQuery, setListQuery] = useState("");

  useEffect(() => {
    if (!isOpen || !onSelectListFilter) return;
    let cancelled = false;
    getMyListsAction()
      .then((rows) => {
        if (!cancelled) setAvailableLists(rows);
      })
      .catch(() => {
        // Silencioso si no hay listas accesibles
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, onSelectListFilter]);

  const visibleLists = useMemo(() => {
    const q = normalizeSearchText(listQuery);
    return q
      ? availableLists.filter((l) => normalizeSearchText(l.name).includes(q))
      : availableLists;
  }, [availableLists, listQuery]);

  async function handleToggleList(list: UserPlaceListSummary) {
    if (!onSelectListFilter || selectingListId) return;
    if (activeListFilter?.id === list.id) {
      onSelectListFilter(null);
      return;
    }
    if (!list.isAuto && list.placeIds.length > 0) {
      onSelectListFilter({
        id: list.id,
        name: list.name,
        icon: list.icon || "bookmark",
        placeIds: list.placeIds,
      });
      return;
    }
    setSelectingListId(list.id);
    try {
      const items = await getListItemsAction(list.id);
      onSelectListFilter({
        id: list.id,
        name: list.name,
        icon: list.icon || "bookmark",
        placeIds: items.map((it) => it.placeId),
      });
    } finally {
      setSelectingListId(null);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const visibleTags = useMemo(() => {
    const q = normalizeSearchText(tagQuery);
    const filtered = q
      ? tags.filter(
          (tg) =>
            normalizeSearchText(tg.name).includes(q) ||
            (Array.isArray(tg.synonyms) &&
              tg.synonyms.some((syn) => normalizeSearchText(syn).includes(q)))
        )
      : tags;
    const selectedSet = new Set(selectedTags);
    const sorted = [...filtered].sort((a, b) => {
      const aSel = selectedSet.has(a.id) ? 0 : 1;
      const bSel = selectedSet.has(b.id) ? 0 : 1;
      return aSel - bSel;
    });
    return q || showAllTags ? sorted : sorted.slice(0, Math.max(14, selectedTags.length));
  }, [tags, tagQuery, showAllTags, selectedTags]);

  const visibleDishes = useMemo(() => {
    const q = normalizeSearchText(dishQuery);
    const filtered = q ? dishes.filter((d) => normalizeSearchText(d.name).includes(q)) : dishes;
    const selectedSet = new Set(selectedDishes);
    const sorted = [...filtered].sort((a, b) => {
      const aSel = selectedSet.has(a.normalizedName) ? 0 : 1;
      const bSel = selectedSet.has(b.normalizedName) ? 0 : 1;
      return aSel - bSel;
    });
    return q || showAllDishes ? sorted : sorted.slice(0, Math.max(12, selectedDishes.length));
  }, [dishes, dishQuery, showAllDishes, selectedDishes]);

  if (!isOpen) return null;

  function toggleOccasion(id: string) {
    if (selectedOccasions.includes(id)) {
      onSelectOccasions(selectedOccasions.filter((o) => o !== id));
    } else {
      onSelectOccasions([...selectedOccasions, id]);
    }
  }

  function toggleTag(id: string) {
    if (!onSelectTags) return;
    if (selectedTags.includes(id)) {
      onSelectTags(selectedTags.filter((tg) => tg !== id));
    } else {
      onSelectTags([...selectedTags, id]);
    }
  }

  function toggleDish(normalizedName: string) {
    if (!onSelectDishes) return;
    if (selectedDishes.includes(normalizedName)) {
      onSelectDishes(selectedDishes.filter((d) => d !== normalizedName));
    } else {
      onSelectDishes([...selectedDishes, normalizedName]);
    }
  }

  return (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 !mt-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-sm gm-backdrop-in text-left"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 flex flex-col max-h-[95dvh] sm:max-h-[92dvh] overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />
        {/* Cabecera estilo DESIGN.md */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/60 dark:border-orange-900/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-xl">tune</span>
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-slate-100 tracking-tight">
                {t("assistant.title")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t("assistant.subtitle")}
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

        {/* Contenido scrollable */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* 1. Planes / Categorías */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t("assistant.step1_title")} ({occasions.length})
              </label>
              {selectedOccasions.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectOccasions([])}
                  className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                >
                  {t("common.clear")} ({selectedOccasions.length})
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {occasions.map((occ) => {
                const active = selectedOccasions.includes(occ.id);
                return (
                  <button
                    key={occ.id}
                    type="button"
                    onClick={() => toggleOccasion(occ.id)}
                    className={`p-2.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-1.5 transition cursor-pointer ${
                      active
                        ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                        : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-orange-300 dark:hover:border-orange-800"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <OccasionIcon icon={occ.icon} className="text-sm shrink-0" msClassName="text-[16px]" />
                      <span className="truncate">{occ.name}</span>
                    </span>
                    {typeof occ.placesCount === "number" && occ.placesCount > 0 && (
                      <span
                        className={`text-[10px] shrink-0 ${
                          active ? "text-white/80" : "text-slate-400"
                        }`}
                      >
                        {occ.placesCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Etiquetas / Especialidades */}
          {tags.length > 0 && onSelectTags && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t("places.tags_title")} ({tags.length})
                </label>
                {selectedTags.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectTags([])}
                    className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                  >
                    {t("common.clear")} ({selectedTags.length})
                  </button>
                )}
              </div>

              {tags.length > 10 && (
                <div className="relative mb-2.5">
                  <span className="material-symbols-outlined text-sm text-slate-400 absolute left-3 top-2 pointer-events-none">
                    search
                  </span>
                  <input
                    type="text"
                    value={tagQuery}
                    onChange={(e) => setTagQuery(e.target.value)}
                    placeholder="Buscar etiqueta (#tapas, #pizza, #brasa...)"
                    className="w-full pl-8 pr-8 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                  />
                  {tagQuery && (
                    <button
                      type="button"
                      onClick={() => setTagQuery("")}
                      className="absolute right-2.5 top-1.5 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {visibleTags.map((tg) => {
                  const active = selectedTags.includes(tg.id);
                  return (
                    <button
                      key={tg.id}
                      type="button"
                      onClick={() => toggleTag(tg.id)}
                      className={`px-3 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                        active
                          ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                          : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-orange-300"
                      }`}
                    >
                      #{tg.name}
                      {tg.placesCount > 0 && (
                        <span className={`ml-1 text-[10px] ${active ? "text-white/80" : "text-slate-400"}`}>
                          ({tg.placesCount})
                        </span>
                      )}
                    </button>
                  );
                })}
                {!tagQuery.trim() && tags.length > 14 && (
                  <button
                    type="button"
                    onClick={() => setShowAllTags((prev) => !prev)}
                    className="px-3 py-1 rounded-full text-xs font-bold border border-dashed border-orange-400/70 text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/30 transition cursor-pointer"
                  >
                    {showAllTags
                      ? t("assistant.show_less")
                      : t("assistant.more_tags", { count: tags.length - 14 })}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 2b. Platos estrella («Qué pedir») — solo si hay sitios con platos estrella */}
          {(dishes.length > 0 || (onToggleWithDishes && withDishesCount > 0)) && (() => {
            const showDishPicker = Boolean(
              dishes.length > 0 && onSelectDishes && (!onToggleWithDishes || onlyWithDishes)
            );
            return (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t("places.dishes_filter_title")} ({dishes.length})
                </label>
                {selectedDishes.length > 0 && onSelectDishes && (
                  <button
                    type="button"
                    onClick={() => onSelectDishes([])}
                    className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                  >
                    {t("common.clear")} ({selectedDishes.length})
                  </button>
                )}
              </div>

              {onToggleWithDishes && withDishesCount > 0 && (
                <button
                  type="button"
                  onClick={() => onToggleWithDishes(!onlyWithDishes)}
                  title={t("places.with_dishes_tooltip")}
                  className={`w-full p-2.5 rounded-2xl border font-bold text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                    onlyWithDishes
                      ? "bg-orange-50 dark:bg-orange-950/50 border-orange-300 dark:border-orange-800 text-orange-800 dark:text-orange-200"
                      : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="leading-none">🍽️</span>
                    <span>{t("places.with_dishes_btn")}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        onlyWithDishes
                          ? "bg-orange-600 text-white"
                          : "bg-orange-100 dark:bg-orange-900/60 text-orange-700 dark:text-orange-300"
                      }`}
                    >
                      {withDishesCount}
                    </span>
                  </span>
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-black ${
                      onlyWithDishes ? "bg-orange-600 text-white" : "bg-slate-200 dark:bg-slate-700 text-transparent"
                    }`}
                  >
                    ✓
                  </span>
                </button>
              )}

              {showDishPicker && dishes.length > 8 && (
                <div className="relative">
                  <span className="material-symbols-outlined text-sm text-slate-400 absolute left-3 top-2 pointer-events-none">
                    search
                  </span>
                  <input
                    type="text"
                    value={dishQuery}
                    onChange={(e) => setDishQuery(e.target.value)}
                    placeholder={t("places.dishes_search_placeholder")}
                    className="w-full pl-8 pr-8 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                  />
                  {dishQuery && (
                    <button
                      type="button"
                      onClick={() => setDishQuery("")}
                      className="absolute right-2.5 top-1.5 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              )}

              {showDishPicker && (
                <div className="flex flex-wrap gap-1.5">
                  {visibleDishes.map((dish) => {
                    const active = selectedDishes.includes(dish.normalizedName);
                    return (
                      <button
                        key={dish.normalizedName}
                        type="button"
                        onClick={() => toggleDish(dish.normalizedName)}
                        className={`px-3 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                          active
                            ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                            : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-orange-300"
                        }`}
                      >
                        🍽️ {dish.name}
                        {dish.placesCount > 1 && (
                          <span className={`ml-1 text-[10px] ${active ? "text-white/80" : "text-slate-400"}`}>
                            ({dish.placesCount})
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {!dishQuery.trim() && dishes.length > 12 && (
                    <button
                      type="button"
                      onClick={() => setShowAllDishes((prev) => !prev)}
                      className="px-3 py-1 rounded-full text-xs font-bold border border-dashed border-orange-400/70 text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/30 transition cursor-pointer"
                    >
                      {showAllDishes
                        ? t("assistant.show_less")
                        : `+${dishes.length - 12}`}
                    </button>
                  )}
                </div>
              )}
            </div>
            );
          })()}

          {/* 3. Rango de precio */}
          <div>
            <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-2">
              {t("assistant.step2_title")}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: "€", label: "< 20 €" },
                { id: "€€", label: "20-30 €" },
                { id: "€€€", label: "30-40 €" },
                { id: "€€€€", label: "> 40 €" },
              ].map((p) => {
                const active = selectedPrice === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPrice(active ? null : p.id)}
                    className={`py-2 px-3 rounded-full text-xs font-bold border transition cursor-pointer ${
                      active
                        ? "bg-emerald-600 border-emerald-600 text-white shadow-xs"
                        : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-300"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5 italic">
              {t("assistant.step2_hint")}
            </p>
          </div>

          {/* 4. Localización */}
          <div className="space-y-2.5">
            <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              {t("assistant.step3_title")}
            </label>

            {(countries.length > 0 || cities.length > 0) && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {countries.length > 0 && onSelectCountries && (
                    <MultiSearchableSelect
                      fullWidth
                      values={selectedCountries}
                      onChange={onSelectCountries}
                      options={countries}
                      placeholder={`${t("places.all_countries")} (${countries.length})`}
                      clearLabel={t("places.clear_filter")}
                      searchPlaceholder={t("location.country_placeholder")}
                      icon={
                        <span className="material-symbols-outlined text-base leading-none">
                          public
                        </span>
                      }
                    />
                  )}

                  {cities.length > 0 && onSelectCities && (
                    <MultiSearchableSelect
                      fullWidth
                      values={selectedCities}
                      onChange={onSelectCities}
                      options={cities}
                      placeholder={`${t("places.all_cities")} (${cities.length})`}
                      clearLabel={t("places.clear_filter")}
                      searchPlaceholder={t("location.city_placeholder")}
                      icon={
                        <span className="material-symbols-outlined text-base leading-none">
                          location_city
                        </span>
                      }
                    />
                  )}
                </div>

                {selectedCities.length > 0 && towns.length > 1 && onSelectTowns && (
                  <div className="gm-panel-reveal">
                    <MultiSearchableSelect
                      fullWidth
                      values={selectedTowns}
                      onChange={onSelectTowns}
                      options={towns}
                      placeholder={`${t("places.towns_filter")} (${towns.length})`}
                      clearLabel={t("places.clear_filter")}
                      searchPlaceholder={t("places.search_towns_placeholder")}
                      icon={
                        <span className="material-symbols-outlined text-base leading-none">
                          holiday_village
                        </span>
                      }
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleNearMe}
                className={`flex-1 min-w-0 py-2.5 px-3.5 sm:px-4 rounded-full text-xs font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  nearMeActive
                    ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                    : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-orange-300"
                }`}
              >
                <span className="material-symbols-outlined text-base leading-none shrink-0">near_me</span>
                <span className="truncate">{nearMeActive ? t("assistant.step3_active") : t("assistant.step3_inactive")}</span>
              </button>

              {nearMeActive && (
                <select
                  value={radiusKm}
                  onChange={(e) => onChangeRadius(Number(e.target.value))}
                  className="py-2.5 px-3 rounded-full text-xs font-bold bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 cursor-pointer shrink-0"
                >
                  <option value={1}>1 km</option>
                  <option value={5}>5 km</option>
                  <option value={10}>10 km</option>
                  <option value={25}>25 km</option>
                </select>
              )}
            </div>
          </div>

          {/* 5. Experiencia */}
          <div>
            <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-2">
              {t("assistant.step4_title")}
            </label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onSelectExperience(experienceFilter === "untried" ? "all" : "untried")}
                className={`p-2.5 rounded-2xl border font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  experienceFilter === "untried"
                    ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                    : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <span className="material-symbols-outlined text-base leading-none">auto_awesome</span>
                <span>{t("assistant.untried")}</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectExperience(experienceFilter === "visited_by_me" ? "all" : "visited_by_me")}
                className={`p-2.5 rounded-2xl border font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  experienceFilter === "visited_by_me"
                    ? "bg-emerald-600 border-emerald-600 text-white shadow-xs"
                    : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <span className="material-symbols-outlined text-base leading-none">check_circle</span>
                <span>{t("assistant.visited_by_me")}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onToggleFavorites
                    ? onToggleFavorites(!onlyFavorites)
                    : onSelectExperience(experienceFilter === "favorite" ? "all" : "favorite")
                }
                className={`p-2.5 rounded-2xl border font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  onlyFavorites || experienceFilter === "favorite"
                    ? "bg-amber-500 border-amber-500 text-slate-950 shadow-xs"
                    : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <span className="material-symbols-outlined text-base leading-none">star</span>
                <span>{t("assistant.favorites_only")}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onTogglePending
                    ? onTogglePending(!onlyPending)
                    : onSelectExperience(experienceFilter === "pending" ? "all" : "pending")
                }
                className={`p-2.5 rounded-2xl border font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  onlyPending || experienceFilter === "pending"
                    ? "bg-amber-500 border-amber-500 text-slate-950 shadow-xs"
                    : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <span className="material-symbols-outlined text-base leading-none">schedule</span>
                <span>{t("places.want_to_go")}</span>
              </button>
            </div>
            {onToggleAddedByMe && (
              <button
                type="button"
                onClick={() => onToggleAddedByMe(!onlyAddedByMe)}
                className={`mt-2 w-full p-2.5 rounded-2xl border font-bold text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  onlyAddedByMe
                    ? "bg-orange-50 dark:bg-orange-950/50 border-orange-300 dark:border-orange-800 text-orange-800 dark:text-orange-200"
                    : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base leading-none text-orange-600">
                    person_pin_circle
                  </span>
                  <span>{t("places.only_added_by_me")}</span>
                </span>
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-black ${
                    onlyAddedByMe ? "bg-orange-600 text-white" : "bg-slate-200 dark:bg-slate-700 text-transparent"
                  }`}
                >
                  ✓
                </span>
              </button>
            )}
            {onToggleGroupUntried && (
              <button
                type="button"
                onClick={() => onToggleGroupUntried(!onlyGroupUntried)}
                className={`mt-2 w-full p-2.5 rounded-2xl border font-bold text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  onlyGroupUntried
                    ? "bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200"
                    : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base leading-none text-indigo-600">
                    new_releases
                  </span>
                  <span>{t("places.only_group_untried")}</span>
                </span>
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-black ${
                    onlyGroupUntried ? "bg-indigo-600 text-white" : "bg-slate-200 dark:bg-slate-700 text-transparent"
                  }`}
                >
                  ✓
                </span>
              </button>
            )}
            {canUseGroups && onToggleGroupGems && (
              <button
                type="button"
                onClick={() => onToggleGroupGems(!onlyGroupGems)}
                title={t("places.group_gems_tooltip")}
                className={`mt-2 w-full p-2.5 rounded-2xl border font-bold text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  onlyGroupGems
                    ? "bg-violet-50 dark:bg-violet-950/50 border-violet-300 dark:border-violet-800 text-violet-800 dark:text-violet-200"
                    : "bg-[#f8f9ff] dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span className="leading-none">💎</span>
                  <span>{t("places.group_gems_btn")}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                      onlyGroupGems
                        ? "bg-violet-600 text-white"
                        : "bg-violet-100 dark:bg-violet-900/60 text-violet-700 dark:text-violet-300"
                    }`}
                  >
                    {groupGemsCount}
                  </span>
                </span>
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-black ${
                    onlyGroupGems ? "bg-violet-600 text-white" : "bg-slate-200 dark:bg-slate-700 text-transparent"
                  }`}
                >
                  ✓
                </span>
              </button>
            )}
          </div>

          {/* 6. Nota mínima */}
          {onSelectMinRating && (
            <div>
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-2">
                <span className="material-symbols-outlined text-sm text-amber-500 leading-none">star</span>
                <span>{t("places.min_rating_label")}</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[
                  { val: null as number | null, label: t("places.min_rating_any") },
                  { val: 7, label: "★ 7+" },
                  { val: 8, label: "★ 8+" },
                  { val: 9, label: "★ 9+" },
                ].map((opt) => {
                  const active = minRating === opt.val;
                  return (
                    <button
                      key={String(opt.val)}
                      type="button"
                      onClick={() => onSelectMinRating(opt.val)}
                      className={`py-2 px-2 rounded-full text-xs font-bold transition active:scale-95 cursor-pointer border truncate ${
                        active
                          ? "bg-amber-500 border-amber-500 text-white shadow-xs"
                          : "bg-[#f8f9ff] dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6b. Comentarios mínimos */}
          {onSelectMinComments && (
            <div>
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-2">
                <span className="material-symbols-outlined text-sm text-sky-500 leading-none">forum</span>
                <span>{t("places.min_comments_label")}</span>
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {[
                  { val: null as number | null, label: t("places.min_rating_any") },
                  { val: 1, label: "1+" },
                  { val: 2, label: "2+" },
                  { val: 4, label: "4+" },
                  { val: 6, label: "6+" },
                ].map((opt) => {
                  const active = minComments === opt.val;
                  return (
                    <button
                      key={String(opt.val)}
                      type="button"
                      onClick={() => onSelectMinComments(opt.val)}
                      className={`py-2 px-2 rounded-full text-xs font-bold transition active:scale-95 cursor-pointer border truncate ${
                        active
                          ? "bg-sky-600 border-sky-600 text-white shadow-xs"
                          : "bg-[#f8f9ff] dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 7. Plan con amigos (pendientes o por descubrir para los usuarios elegidos) */}
          {canUseGroups && friendOptions.length > 0 && onSelectFriends && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <span className="material-symbols-outlined text-sm text-orange-600 leading-none">
                      diversity_3
                    </span>
                    <span>{t("friends_filter.title")}</span>
                  </label>
                  <HelpTip text={t("help.tip_friends_filter")} align="left" position="top" />
                </div>
                {selectedFriendIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectFriends([])}
                    className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    {t("friends_filter.clear")}
                  </button>
                )}
              </div>

              <MultiSearchableSelect
                values={selectedFriendIds}
                onChange={onSelectFriends}
                options={friendOptions}
                placeholder={t("friends_filter.select_placeholder")}
                clearLabel={t("friends_filter.clear")}
                searchPlaceholder={t("friends_filter.search_placeholder")}
                emptyText={t("places.no_results")}
                icon={<span className="material-symbols-outlined text-[15px] leading-none">person_add</span>}
                fullWidth
              />

              {selectedFriendIds.length > 0 && onChangeFriendsFilterMode && (
                <div className="space-y-2.5 pt-1">
                  <CustomSelect
                    value={friendsFilterMode}
                    onChange={onChangeFriendsFilterMode}
                    align="left"
                    fullWidth
                    buttonClassName="px-3.5 py-2.5 text-xs"
                    ariaLabel={t("friends_filter.title")}
                    options={[
                      {
                        value: "untried_or_pending",
                        label: t("friends_filter.mode_untried_or_pending"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-orange-600">auto_awesome</span>,
                      },
                      {
                        value: "pending_all",
                        label: t("friends_filter.mode_pending_all"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-amber-500">schedule</span>,
                      },
                      {
                        value: "pending_any",
                        label: t("friends_filter.mode_pending_any"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-amber-500">hourglass_top</span>,
                      },
                      {
                        value: "pending_any_even_visited",
                        label: t("friends_filter.mode_pending_any_even_visited"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-amber-600">bookmark</span>,
                      },
                      {
                        value: "favorites_any",
                        label: t("friends_filter.mode_favorites_any"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-rose-500">favorite</span>,
                      },
                      {
                        value: "favorites_all",
                        label: t("friends_filter.mode_favorites_all"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-rose-600">volunteer_activism</span>,
                      },
                      {
                        value: "favorite_for_new",
                        label: t("friends_filter.mode_favorite_for_new"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-pink-500">redeem</span>,
                      },
                      {
                        value: "rated_high_any",
                        label: t("friends_filter.mode_rated_high_any"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-yellow-500">star</span>,
                      },
                      {
                        value: "discover_for_some",
                        label: t("friends_filter.mode_discover_for_some"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-indigo-500">explore</span>,
                      },
                      {
                        value: "visited_all",
                        label: t("friends_filter.mode_visited_all"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-emerald-600">check_circle</span>,
                      },
                      {
                        value: "added_by_group",
                        label: t("friends_filter.mode_added_by_group"),
                        icon: <span className="material-symbols-outlined text-sm leading-none text-sky-600">person_pin_circle</span>,
                      },
                    ]}
                  />

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug px-1">
                    {t(`friends_filter.desc_${friendsFilterMode}`)}
                  </p>

                  {onToggleIncludeMeWithFriends && (
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includeMeWithFriends}
                        onChange={(e) => onToggleIncludeMeWithFriends(e.target.checked)}
                        className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                      />
                      <span>{t("friends_filter.include_me")}</span>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 7b. Filtro por lista / guía */}
          {onSelectListFilter && (availableLists.length > 0 || activeListFilter) && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm text-orange-600 leading-none">
                    bookmarks
                  </span>
                  <span>
                    {t("assistant.filter_by_list")}
                    {availableLists.length > 0 ? ` (${availableLists.length})` : ""}
                  </span>
                </label>
                {activeListFilter && (
                  <button
                    type="button"
                    onClick={() => onSelectListFilter(null)}
                    className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                  >
                    {t("places.clear_filter")}
                  </button>
                )}
              </div>

              {availableLists.length > 6 && (
                <input
                  type="text"
                  value={listQuery}
                  onChange={(e) => setListQuery(e.target.value)}
                  placeholder={t("assistant.list_search_placeholder")}
                  className="w-full px-3 py-1.5 mb-2 rounded-full border border-slate-200 dark:border-slate-700 bg-[#f8f9ff] dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                />
              )}

              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {visibleLists.map((list) => {
                  const active = activeListFilter?.id === list.id;
                  const loadingThis = selectingListId === list.id;
                  return (
                    <button
                      key={list.id}
                      type="button"
                      disabled={Boolean(selectingListId)}
                      onClick={() => handleToggleList(list)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition active:scale-95 cursor-pointer border disabled:opacity-60 ${
                        active
                          ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                          : "bg-[#f8f9ff] dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-orange-300"
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[14px] leading-none ${
                          active ? "text-white" : "text-orange-600 dark:text-orange-400"
                        }`}
                      >
                        {loadingThis ? "progress_activity" : list.icon || "bookmark"}
                      </span>
                      <span className="truncate max-w-[180px]">{list.name}</span>
                      <span
                        className={`text-[10px] ${
                          active ? "text-white/80" : "text-slate-400"
                        }`}
                      >
                        {list.placesCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 8. Filtro por espacio (solo en vista combinada «Todos mis sitios») */}
          {spaces.length > 1 && onToggleSpace && (
            <div>
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-2">
                <span className="material-symbols-outlined text-sm text-orange-600 leading-none">workspaces</span>
                <span>{t("spaces.filter_by_space")}</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {spaces.map((sp) => {
                  const active = selectedSpaceIds.includes(sp.id);
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onToggleSpace(sp.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition active:scale-95 cursor-pointer border ${
                        active
                          ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                          : "bg-[#f8f9ff] dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <span>{sp.icon || "🍻"}</span>
                      <span>{sp.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {/* 9. Locales cerrados permanentemente */}
          {onToggleShowClosed && (closedPlacesCount > 0 || showClosedPlaces) && (
            <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 cursor-pointer select-none">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <span>⚠️</span>
                  <span>
                    {t("assistant.show_closed_places")}
                    {closedPlacesCount > 0 ? ` (${closedPlacesCount})` : ""}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t("assistant.show_closed_places_hint")}
                </p>
              </div>
              <input
                type="checkbox"
                checked={showClosedPlaces}
                onChange={(e) => onToggleShowClosed(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500 shrink-0"
              />
            </label>
          )}
        </div>

        {/* Pie del modal */}
        <div className="px-4 sm:px-6 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:py-3.5 bg-white dark:bg-slate-900 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onReset}
            className="px-4 py-2 rounded-full bg-[#f2f3ff] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            {t("assistant.reset")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 sm:flex-none px-6 py-2.5 rounded-full text-xs font-extrabold bg-orange-600 hover:bg-orange-700 text-white transition cursor-pointer shadow-sm"
          >
            {t("assistant.view_results")}
            {typeof matchingCount === "number" ? ` (${matchingCount})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
