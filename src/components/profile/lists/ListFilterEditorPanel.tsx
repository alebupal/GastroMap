"use client";

import type { Dispatch, SetStateAction } from "react";
import type { ListEditorData } from "@/lib/actions/lists";
import type { ListFilterCriteria } from "@/lib/list-filters";
import { OccasionIcon } from "@/components/ui/OccasionIcon";
import { useT } from "@/lib/i18n/client";

const PRICE_OPTIONS = ["€", "€€", "€€€", "€€€€"];

interface ListFilterEditorPanelProps {
  loading: boolean;
  saving: boolean;
  editorData?: ListEditorData;
  draftIsAuto: boolean;
  draftCriteria: ListFilterCriteria;
  activeFilterPreviewCount: number;
  onIsAutoChange: (isAuto: boolean) => void;
  onCriteriaChange: Dispatch<SetStateAction<ListFilterCriteria>>;
  onToggleCriteriaItem: (
    key: "selectedCities" | "selectedCountries" | "selectedOccasions" | "selectedTags" | "selectedPrices",
    value: string
  ) => void;
  onCancel: () => void;
  onSave: () => void;
}

export function ListFilterEditorPanel({
  loading,
  saving,
  editorData,
  draftIsAuto,
  draftCriteria,
  activeFilterPreviewCount,
  onIsAutoChange,
  onCriteriaChange,
  onToggleCriteriaItem,
  onCancel,
  onSave,
}: ListFilterEditorPanelProps) {
  const { t } = useT();

  return (
    <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-900/60 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="inline-flex p-1 rounded-full bg-[#f2f3ff] dark:bg-slate-800 gap-1">
          <button
            type="button"
            onClick={() => onIsAutoChange(true)}
            className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer inline-flex items-center gap-1 ${
              draftIsAuto
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <span className="material-symbols-outlined text-xs leading-none">bolt</span>
            <span>{t("lists.mode_auto")}</span>
          </button>
          <button
            type="button"
            onClick={() => onIsAutoChange(false)}
            className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
              !draftIsAuto
                ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            {t("lists.mode_manual")}
          </button>
        </div>

        {draftIsAuto && (
          <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
            {t("lists.auto_live_count", {
              count: String(activeFilterPreviewCount),
            })}
          </span>
        )}
      </div>

      {loading ? (
        <div className="h-24 rounded-xl gm-shimmer" />
      ) : !draftIsAuto ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
          En modo{" "}
          <strong className="text-slate-700 dark:text-slate-200">{t("lists.mode_manual")}</strong>{" "}
          tú eliges los sitios manualmente desde la tabla o desde cada tarjeta. Selecciona{" "}
          <strong className="text-indigo-600 dark:text-indigo-400">⚡ {t("lists.mode_auto")}</strong>{" "}
          arriba para definir reglas automáticas.
        </p>
      ) : (
        editorData && (
          <div className="space-y-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t("lists.auto_toggle_hint")}
            </p>

            <div className="space-y-1">
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {t("lists.filter_text_label")}
              </label>
              <input
                type="text"
                value={draftCriteria.textSearch || ""}
                onChange={(e) =>
                  onCriteriaChange((prev) => ({
                    ...prev,
                    textSearch: e.target.value,
                  }))
                }
                placeholder={t("lists.filter_text_placeholder")}
                className="w-full px-3 py-1.5 rounded-xl text-base sm:text-xs bg-[#f8f9ff] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            {editorData.cities.length > 0 && (
              <div className="space-y-1">
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {t("lists.filter_cities_label")}
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {editorData.cities.map((c) => {
                    const active = (draftCriteria.selectedCities || []).includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onToggleCriteriaItem("selectedCities", c)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer border ${
                          active
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "bg-[#f8f9ff] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {editorData.countries.length > 1 && (
              <div className="space-y-1">
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {t("lists.filter_countries_label")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {editorData.countries.map((co) => {
                    const active = (draftCriteria.selectedCountries || []).includes(co);
                    return (
                      <button
                        key={co}
                        type="button"
                        onClick={() => onToggleCriteriaItem("selectedCountries", co)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer border ${
                          active
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "bg-[#f8f9ff] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {co}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {editorData.occasions.length > 0 && (
              <div className="space-y-1">
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {t("lists.filter_occasions_label")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {editorData.occasions.map((occ) => {
                    const active = (draftCriteria.selectedOccasions || []).includes(occ.id);
                    return (
                      <button
                        key={occ.id}
                        type="button"
                        onClick={() => onToggleCriteriaItem("selectedOccasions", occ.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer border ${
                          active
                            ? "bg-orange-600 border-orange-600 text-white"
                            : "bg-[#f8f9ff] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <OccasionIcon icon={occ.icon} msClassName="text-[13px]" />
                        <span>{occ.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {editorData.tags.length > 0 && (
              <div className="space-y-1">
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {t("lists.filter_tags_label")}
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {editorData.tags.map((tag) => {
                    const active = (draftCriteria.selectedTags || []).includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => onToggleCriteriaItem("selectedTags", tag)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer border ${
                          active
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "bg-[#f8f9ff] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {t("lists.filter_prices_label")}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PRICE_OPTIONS.map((price) => {
                  const active = (draftCriteria.selectedPrices || []).includes(price);
                  return (
                    <button
                      key={price}
                      type="button"
                      onClick={() => onToggleCriteriaItem("selectedPrices", price)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer border ${
                        active
                          ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                          : "bg-[#f8f9ff] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {price}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )
      )}

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          {t("common.cancel")}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className="px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
        >
          {saving ? t("common.loading") : t("lists.save_filters_btn")}
        </button>
      </div>
    </div>
  );
}
