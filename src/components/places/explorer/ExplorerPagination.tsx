"use client";

import { useT } from "@/lib/i18n/client";

interface ExplorerPaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export function ExplorerPagination({
  currentPage,
  totalPages,
  onPageChange,
}: ExplorerPaginationProps) {
  const { t } = useT();

  return (
    <nav className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 px-3 sm:px-3.5 py-2 rounded-2xl shadow-sm border border-slate-200/70 dark:border-slate-800/70 mt-2">
      <button
        type="button"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage <= 1}
        aria-label={t("places.previous")}
        className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
      >
        <span className="material-symbols-outlined text-sm leading-none">chevron_left</span>
        <span className="hidden sm:inline">{t("places.previous")}</span>
      </button>

      <span className="sm:hidden px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-extrabold whitespace-nowrap">
        {currentPage} / {totalPages}
      </span>

      <div className="hidden sm:flex items-center gap-1 font-semibold text-xs">
        {Array.from({ length: totalPages }, (_, idx) => idx + 1)
          .filter(
            (p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1
          )
          .map((p, idx, arr) => {
            const prev = arr[idx - 1];
            const showEllipsis = prev && p - prev > 1;
            return (
              <span key={p} className="flex items-center gap-1">
                {showEllipsis && (
                  <span className="text-slate-400 px-0.5 text-xs">…</span>
                )}
                <button
                  type="button"
                  onClick={() => onPageChange(p)}
                  className={`w-7 h-7 rounded-full font-bold text-xs flex items-center justify-center transition cursor-pointer ${
                    currentPage === p
                      ? "bg-orange-600 text-white shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {p}
                </button>
              </span>
            );
          })}
      </div>

      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage >= totalPages}
        aria-label={t("places.next")}
        className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-900 dark:text-orange-200 text-xs font-bold hover:bg-orange-200 dark:hover:bg-orange-900/60 disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
      >
        <span className="hidden sm:inline">{t("places.next")}</span>
        <span className="material-symbols-outlined text-sm leading-none">chevron_right</span>
      </button>
    </nav>
  );
}
