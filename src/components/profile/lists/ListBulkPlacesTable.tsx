"use client";

import type { Dispatch, SetStateAction } from "react";
import type { ListEditorData } from "@/lib/actions/lists";
import { parseCityCountry } from "@/lib/location";
import { useT } from "@/lib/i18n/client";

export interface ListBulkTableView {
  data: ListEditorData;
  rows: ListEditorData["candidates"];
  savedSet: Set<string>;
  addCount: number;
  remCount: number;
}

interface ListBulkPlacesTableProps {
  loading: boolean;
  saving: boolean;
  tableView: ListBulkTableView | null;
  tableSearch: string;
  tableCity: string;
  tableOccasion: string;
  tableStatus: "all" | "in" | "out";
  draftSelectedIds: Set<string>;
  onSearchChange: (val: string) => void;
  onCityChange: (val: string) => void;
  onOccasionChange: (val: string) => void;
  onStatusChange: (val: "all" | "in" | "out") => void;
  onDraftSelectedIdsChange: Dispatch<SetStateAction<Set<string>>>;
  onCancel: () => void;
  onSave: () => void;
}

export function ListBulkPlacesTable({
  loading,
  saving,
  tableView,
  tableSearch,
  tableCity,
  tableOccasion,
  tableStatus,
  draftSelectedIds,
  onSearchChange,
  onCityChange,
  onOccasionChange,
  onStatusChange,
  onDraftSelectedIdsChange,
  onCancel,
  onSave,
}: ListBulkPlacesTableProps) {
  const { t } = useT();

  return (
    <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-orange-200/80 dark:border-orange-900/50 space-y-2.5">
      {loading || !tableView ? (
        <div className="h-32 rounded-xl gm-shimmer" />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t("lists.bulk_picker_search")}
              className="sm:col-span-2 px-3 py-1.5 rounded-xl text-base sm:text-xs bg-[#f8f9ff] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
            <select
              value={tableCity}
              onChange={(e) => onCityChange(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl text-base sm:text-xs bg-[#f8f9ff] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              <option value="">{t("lists.bulk_picker_all_cities")}</option>
              {tableView.data.cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={tableOccasion}
              onChange={(e) => onOccasionChange(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl text-base sm:text-xs bg-[#f8f9ff] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              <option value="">{t("lists.table_all_occasions")}</option>
              {tableView.data.occasions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="inline-flex p-0.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 gap-0.5">
              {(
                [
                  { key: "all", label: t("lists.table_filter_all") },
                  { key: "in", label: t("lists.table_filter_in") },
                  { key: "out", label: t("lists.table_filter_out") },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onStatusChange(tab.key)}
                  className={`px-2.5 py-1 rounded-full font-bold transition cursor-pointer ${
                    tableStatus === tab.key
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 font-semibold">
              <button
                type="button"
                disabled={tableView.rows.length === 0}
                onClick={() => {
                  onDraftSelectedIdsChange((prev) => {
                    const next = new Set(prev);
                    for (const r of tableView.rows) next.add(r.id);
                    return next;
                  });
                }}
                className="text-orange-600 hover:underline cursor-pointer disabled:opacity-40"
              >
                {t("lists.table_check_visible")} ({tableView.rows.length})
              </button>
              <button
                type="button"
                disabled={tableView.rows.length === 0}
                onClick={() => {
                  onDraftSelectedIdsChange((prev) => {
                    const next = new Set(prev);
                    for (const r of tableView.rows) next.delete(r.id);
                    return next;
                  });
                }}
                className="text-slate-500 hover:underline cursor-pointer disabled:opacity-40"
              >
                {t("lists.table_uncheck_visible")}
              </button>
            </div>
          </div>

          <div className="border border-slate-200/70 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="max-h-64 overflow-y-auto overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#f8f9ff] dark:bg-slate-800 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-slate-700 z-10">
                  <tr>
                    <th className="py-2 px-2.5 w-8"></th>
                    <th className="py-2 px-2 font-bold">{t("lists.table_col_place")}</th>
                    <th className="py-2 px-2 font-bold">{t("lists.table_col_city")}</th>
                    <th className="py-2 px-2 font-bold hidden sm:table-cell">
                      {t("lists.table_col_price")}
                    </th>
                    <th className="py-2 px-2.5 font-bold text-right">
                      {t("lists.table_col_status")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tableView.rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400 text-[11px]">
                        {t("lists.bulk_picker_empty")}
                      </td>
                    </tr>
                  ) : (
                    tableView.rows.map((row) => {
                      const checked = draftSelectedIds.has(row.id);
                      const wasSaved = tableView.savedSet.has(row.id);
                      const cityDisplay = parseCityCountry(row.city, row.address).city;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => {
                            onDraftSelectedIdsChange((prev) => {
                              const next = new Set(prev);
                              if (next.has(row.id)) next.delete(row.id);
                              else next.add(row.id);
                              return next;
                            });
                          }}
                          className={`cursor-pointer transition ${
                            checked
                              ? "bg-orange-50/40 dark:bg-orange-950/20"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          }`}
                        >
                          <td className="py-2 px-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {}}
                              className="rounded accent-orange-600 w-3.5 h-3.5 pointer-events-none"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <div className="font-bold text-slate-900 dark:text-slate-100 leading-tight">
                              {row.name}
                            </div>
                            {row.tags.length > 0 && (
                              <div className="text-[10px] text-slate-400 truncate max-w-[180px]">
                                {row.tags
                                  .slice(0, 3)
                                  .map((tg) => `#${tg}`)
                                  .join(" ")}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2 text-slate-600 dark:text-slate-300">
                            {cityDisplay || "—"}
                          </td>
                          <td className="py-2 px-2 text-emerald-700 dark:text-emerald-400 font-bold hidden sm:table-cell">
                            {row.priceRange}
                          </td>
                          <td className="py-2 px-2.5 text-right whitespace-nowrap">
                            {checked && !wasSaved ? (
                              <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                +Añadir
                              </span>
                            ) : !checked && wasSaved ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                                -Quitar
                              </span>
                            ) : checked ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                {t("lists.table_status_in")}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400">
                                {t("lists.table_status_out")}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {tableView.addCount > 0 || tableView.remCount > 0
                ? t("lists.table_pending_changes", {
                    add: String(tableView.addCount),
                    rem: String(tableView.remCount),
                  })
                : t("lists.places_count", {
                    count: String(draftSelectedIds.size),
                  })}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                disabled={
                  saving || (tableView.addCount === 0 && tableView.remCount === 0)
                }
                onClick={onSave}
                className="px-4 py-1.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-40"
              >
                {saving ? t("common.loading") : t("lists.table_save_changes")}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
