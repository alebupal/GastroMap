"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getTrashPlacesAction,
  restorePlaceAction,
  purgePlaceAction,
  type TrashPlaceItem,
} from "@/lib/actions/places";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { PaginationBar } from "@/components/ui/PaginationBar";

interface TrashPlacesPanelProps {
  groupId?: string | null;
  onRestored?: () => void;
}

export function TrashPlacesPanel({ groupId, onRestored }: TrashPlacesPanelProps) {
  const { t } = useT();
  const { toast } = useToast();
  const [items, setItems] = useState<TrashPlaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [itemToPurge, setItemToPurge] = useState<TrashPlaceItem | null>(null);
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);
  const [emptying, setEmptying] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadTrash = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getTrashPlacesAction(groupId);
      setItems(data);
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    loadTrash();
  }, [loadTrash]);

  async function handleRestore(id: string) {
    setBusyId(id);
    const res = await restorePlaceAction(id);
    setBusyId(null);
    if (res.error) {
      toast(res.error, { kind: "error" });
    } else {
      toast(t("trash.restored_toast"), { kind: "success" });
      setItems((prev) => prev.filter((i) => i.id !== id));
      onRestored?.();
    }
  }

  useEffect(() => {
    if (!itemToPurge) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setItemToPurge(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [itemToPurge]);

  async function confirmPurge() {
    if (!itemToPurge) return;
    const target = itemToPurge;
    setItemToPurge(null);
    setBusyId(target.id);
    const res = await purgePlaceAction(target.id);
    setBusyId(null);
    if (res.error) {
      toast(res.error, { kind: "error" });
    } else {
      toast(t("trash.purged_toast"), { kind: "success" });
      setItems((prev) => prev.filter((i) => i.id !== target.id));
    }
  }

  async function handleEmptyTrash() {
    if (items.length === 0) return;
    setConfirmEmptyOpen(false);
    setEmptying(true);
    let failed = 0;
    for (const item of items) {
      const res = await purgePlaceAction(item.id);
      if (res.error) failed += 1;
    }
    setEmptying(false);
    if (failed === 0) {
      setItems([]);
      setPage(1);
      toast(t("trash.emptied_toast"), { kind: "success" });
    } else {
      void loadTrash();
      toast(t("common.error"), { kind: "error" });
    }
  }

  const filteredItems = searchQuery.trim()
    ? items.filter((item) => {
        const q = searchQuery.trim().toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          (item.city || "").toLowerCase().includes(q)
        );
      })
    : items;

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-xs space-y-3 text-left">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/70 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl leading-none">delete_sweep</span>
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              {t("trash.title")} ({items.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("trash.subtitle")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          {items.length > 3 && (
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={t("common.search")}
              className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-[#f8f9ff] dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40 flex-1 sm:w-52"
            />
          )}
          {items.length > 0 && (
            <button
              type="button"
              disabled={emptying}
              onClick={() => setConfirmEmptyOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-900/50 transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              <span className="material-symbols-outlined text-sm leading-none">
                delete_sweep
              </span>
              <span>{t("trash.empty_btn")}</span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-slate-400 py-6 text-center">{t("common.loading")}</p>
      ) : items.length === 0 ? (
        <div className="p-6 rounded-2xl bg-[#f8f9ff] dark:bg-slate-950/60 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
          {t("trash.empty")}
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {paginatedItems.map((item) => {
              const busy = busyId === item.id;
              return (
              <div
                key={item.id}
                className="p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#f8f9ff] dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                      {item.name}
                    </span>
                    {!groupId && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-800/60">
                        {item.groupId ? `${item.groupIcon || "🍻"} ${item.groupName}` : `🏠 ${t("spaces.personal_map")}`}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {item.city ? `${item.city} • ` : ""}
                    {t("trash.deleted_on", {
                      date: new Date(item.deletedAt).toLocaleDateString(),
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRestore(item.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">
                      restore_from_trash
                    </span>
                    <span>{t("trash.restore_btn")}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setItemToPurge(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/60 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 transition cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">
                      delete_forever
                    </span>
                    <span>{t("trash.purge_btn")}</span>
                  </button>
                </div>
              </div>
            );
          })}
          </div>

          <PaginationBar
            currentPage={safePage}
            totalItems={filteredItems.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel={t("pagination.places")}
            storageKey="trash"
          />
        </>
      )}

      {itemToPurge && (
        <div
          className="fixed inset-0 z-[1300] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={t("trash.purge_btn")}
          onClick={(e) => {
            if (e.target === e.currentTarget) setItemToPurge(null);
          }}
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/70 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-xl leading-none">
                  delete_forever
                </span>
              </div>
              <div className="space-y-1 min-w-0">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {t("trash.purge_btn")}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t("trash.confirm_purge", { name: itemToPurge.name })}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setItemToPurge(null)}
                className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void confirmPurge()}
                className="px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
              >
                {t("trash.purge_btn")}
              </button>
            </div>
          </div>
        </div>
      )}
      {confirmEmptyOpen && (
        <div
          className="fixed inset-0 z-[1300] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={t("trash.empty_btn")}
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmEmptyOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/70 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-xl leading-none">
                  delete_sweep
                </span>
              </div>
              <div className="space-y-1 min-w-0">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {t("trash.empty_btn")}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t("trash.confirm_empty", { count: items.length })}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmEmptyOpen(false)}
                className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleEmptyTrash()}
                className="px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
              >
                {t("trash.empty_btn")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
