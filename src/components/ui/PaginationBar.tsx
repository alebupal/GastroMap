"use client";

import { useEffect, useRef } from "react";

import { useT } from "@/lib/i18n/client";

interface PaginationBarProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
  storageKey?: string;
}

const VALID_PERSISTED_PAGE_SIZES = [5, 10, 15, 20, 50, 10000];

export function PaginationBar({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 20, 50, 10000],
  itemLabel,
  storageKey,
}: PaginationBarProps) {
  const { t } = useT();
  const hydratedRef = useRef(false);
  const resolvedStorageKey = storageKey
    ? `gastromap_admin_page_size_${storageKey}`
    : "gastromap_admin_page_size_default";

  useEffect(() => {
    if (hydratedRef.current || !onPageSizeChange) return;
    hydratedRef.current = true;
    try {
      const raw = localStorage.getItem(resolvedStorageKey);
      if (!raw) return;
      const saved = Number.parseInt(raw, 10);
      if (VALID_PERSISTED_PAGE_SIZES.includes(saved) && saved !== pageSize) {
        onPageSizeChange(saved);
        onPageChange(1);
      }
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, [resolvedStorageKey, pageSize, onPageSizeChange, onPageChange]);

  if (totalItems === 0) return null;

  const effectiveOptions = pageSizeOptions.includes(pageSize)
    ? pageSizeOptions
    : [...pageSizeOptions, pageSize].sort((a, b) => a - b);

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, totalItems);
  const label = itemLabel || t("pagination.records");

  return (
    <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-between gap-2.5 pt-3 px-1 text-xs text-slate-500 dark:text-slate-400">
      <div className="flex items-center gap-2.5 flex-wrap justify-center sm:justify-start">
        <span className="text-[11px] font-medium">
          {t("pagination.showing")}{" "}
          <strong className="text-slate-700 dark:text-slate-200">
            {startIndex}–{endIndex}
          </strong>{" "}
          {t("pagination.of")}{" "}
          <strong className="text-slate-700 dark:text-slate-200">{totalItems}</strong>{" "}
          {label}
        </span>

        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1 text-[11px]">
            <span>{t("pagination.view")}</span>
            <select
              value={pageSize}
              onChange={(e) => {
                const next = Number(e.target.value);
                try {
                  localStorage.setItem(resolvedStorageKey, String(next));
                } catch {
                  // Ignorar errores de almacenamiento
                }
                onPageSizeChange(next);
                onPageChange(1);
              }}
              className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
            >
              {effectiveOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt >= 10000 ? t("places.all") : opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(1)}
            disabled={safePage <= 1}
            aria-label="Primera página"
            className="hidden sm:inline-flex items-center justify-center min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer text-[11px] font-bold"
            title="«"
          >
            «
          </button>
          <button
            type="button"
            onClick={() => onPageChange(safePage - 1)}
            disabled={safePage <= 1}
            aria-label={t("places.previous")}
            className="inline-flex items-center justify-center gap-1 min-h-[36px] sm:min-h-[34px] px-3 sm:px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer text-[11px] font-bold"
          >
            <span>←</span>
            <span className="hidden sm:inline">{t("places.previous")}</span>
          </button>

          <span className="inline-flex items-center justify-center min-h-[36px] sm:min-h-[34px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 text-[11px] font-bold whitespace-nowrap">
            {safePage} / {totalPages}
          </span>

          <button
            type="button"
            onClick={() => onPageChange(safePage + 1)}
            disabled={safePage >= totalPages}
            aria-label={t("places.next")}
            className="inline-flex items-center justify-center gap-1 min-h-[36px] sm:min-h-[34px] px-3 sm:px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer text-[11px] font-bold"
          >
            <span className="hidden sm:inline">{t("places.next")}</span>
            <span>→</span>
          </button>
          <button
            type="button"
            onClick={() => onPageChange(totalPages)}
            disabled={safePage >= totalPages}
            aria-label="Última página"
            className="hidden sm:inline-flex items-center justify-center min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer text-[11px] font-bold"
            title="»"
          >
            »
          </button>
        </div>
      )}
    </div>
  );
}
