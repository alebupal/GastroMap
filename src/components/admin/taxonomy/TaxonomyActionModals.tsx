"use client";

import { OccasionIconPicker, formatOccasionOptionLabel } from "@/components/ui/OccasionIcon";
import { useT } from "@/lib/i18n/client";

interface TaxonomyItem {
  id: string;
  name: string;
  icon?: string;
  type: "occasion" | "tag";
}

interface TaxonomyActionModalsProps {
  loading: boolean;
  alphabeticalOccasions: Array<{ id: string; name: string; icon: string; placesCount: number }>;
  alphabeticalTags: Array<{ id: string; name: string; placesCount: number }>;
  tagsList: Array<{ id: string; name: string; placesCount: number }>;
  itemToMerge: TaxonomyItem | null;
  mergeTarget: string;
  onMergeTargetChange: (val: string) => void;
  onCloseMerge: () => void;
  onConfirmMerge: () => void;
  bulkTagMergeOpen: boolean;
  selectedTagIds: Set<string>;
  bulkTagMergeTarget: string;
  onBulkTagMergeTargetChange: (val: string) => void;
  onCloseBulkTagMerge: () => void;
  onConfirmBulkTagMerge: () => void;
  editingItem: TaxonomyItem | null;
  onEditingItemChange: (item: TaxonomyItem | null) => void;
  onSaveRename: () => void;
}

export function TaxonomyActionModals({
  loading,
  alphabeticalOccasions,
  alphabeticalTags,
  tagsList,
  itemToMerge,
  mergeTarget,
  onMergeTargetChange,
  onCloseMerge,
  onConfirmMerge,
  bulkTagMergeOpen,
  selectedTagIds,
  bulkTagMergeTarget,
  onBulkTagMergeTargetChange,
  onCloseBulkTagMerge,
  onConfirmBulkTagMerge,
  editingItem,
  onEditingItemChange,
  onSaveRename,
}: TaxonomyActionModalsProps) {
  const { t } = useT();

  return (
    <>
      {itemToMerge && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 gm-backdrop-in">
          <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 shadow-xl space-y-4 gm-modal-in">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t("admin_taxonomy.merge_modal_title", { name: itemToMerge.name })}
            </h4>

            <p className="text-xs text-slate-500">
              {t("admin_taxonomy.merge_modal_desc", { name: itemToMerge.name })}
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t("admin_taxonomy.merge_into")}
              </label>
              <select
                value={mergeTarget}
                onChange={(e) => onMergeTargetChange(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                {itemToMerge.type === "occasion"
                  ? alphabeticalOccasions
                      .filter((o) => o.id !== itemToMerge.id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {formatOccasionOptionLabel(o.icon, o.name)} ({o.placesCount})
                        </option>
                      ))
                  : alphabeticalTags
                      .filter((tg) => tg.id !== itemToMerge.id)
                      .map((tg) => (
                        <option key={tg.id} value={tg.id}>
                          #{tg.name} ({tg.placesCount})
                        </option>
                      ))}
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={onCloseMerge}
                className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={onConfirmMerge}
                disabled={loading || !mergeTarget}
                className="flex-1 py-2 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                {loading ? t("admin_taxonomy.merging") : t("admin_taxonomy.confirm_merge_btn")}
              </button>
            </div>
          </div>
        </div>
      )}

      {bulkTagMergeOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 gm-backdrop-in">
          <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 shadow-xl space-y-4 gm-modal-in">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base text-indigo-600">call_merge</span>
              <span>
                {t("admin_taxonomy.merge_selected_title", { count: String(selectedTagIds.size) })}
              </span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("admin_taxonomy.merge_selected_desc")}
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t("admin_taxonomy.merge_target_label")}
              </label>
              <select
                value={bulkTagMergeTarget}
                onChange={(e) => onBulkTagMergeTargetChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {tagsList
                  .filter((tg) => selectedTagIds.has(tg.id))
                  .map((tg) => (
                    <option key={tg.id} value={tg.id}>
                      #{tg.name} ({tg.placesCount})
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={onCloseBulkTagMerge}
                className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={onConfirmBulkTagMerge}
                disabled={loading || !bulkTagMergeTarget}
                className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                {loading ? t("admin_taxonomy.saving") : t("admin_taxonomy.confirm_merge")}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 gm-backdrop-in">
          <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 shadow-xl space-y-4 gm-modal-in">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t(
                editingItem.type === "occasion"
                  ? "admin_taxonomy.rename_title_occasion"
                  : "admin_taxonomy.rename_title_tag"
              )}
            </h4>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t("admin_taxonomy.new_name_label")}
              </label>
              <input
                type="text"
                value={editingItem.name}
                onChange={(e) => onEditingItemChange({ ...editingItem, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>

            {editingItem.type === "occasion" && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {t("admin_taxonomy.choose_emoji")}
                </label>
                <OccasionIconPicker
                  value={editingItem.icon || "🍽️"}
                  onChange={(icon) => onEditingItemChange({ ...editingItem, icon })}
                />
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => onEditingItemChange(null)}
                className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={onSaveRename}
                disabled={loading || !editingItem.name.trim()}
                className="flex-1 py-2 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                {loading ? t("admin_taxonomy.saving") : t("admin_taxonomy.save")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
