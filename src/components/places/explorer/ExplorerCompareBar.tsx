"use client";

import { useT } from "@/lib/i18n/client";

interface ExplorerCompareBarProps {
  count: number;
  onOpenCompare: () => void;
  onClear: () => void;
}

export function ExplorerCompareBar({
  count,
  onOpenCompare,
  onClear,
}: ExplorerCompareBarProps) {
  const { t } = useT();

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-1/2 -translate-x-1/2 z-[955] max-w-[calc(100vw-1.5rem)]">
      <div className="gm-slide-up inline-flex items-center gap-2 sm:gap-2.5 px-3.5 sm:px-4 py-2.5 rounded-full bg-slate-900/95 dark:bg-slate-900 text-white border border-amber-500/40 shadow-2xl backdrop-blur-md">
        <span className="text-xs font-bold flex items-center gap-1.5 whitespace-nowrap min-w-0">
          <span className="material-symbols-outlined text-base text-orange-400 leading-none shrink-0">
            compare_arrows
          </span>
          <span className="truncate">
            {t("places.compare_counter", { count })}
          </span>
        </span>
        <button
          type="button"
          onClick={onOpenCompare}
          disabled={count < 2}
          className="px-3 py-1 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-black text-xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          {t("places.open_compare")}
        </button>
        <button
          type="button"
          onClick={onClear}
          className="text-xs text-slate-400 hover:text-red-400 font-bold p-1 cursor-pointer shrink-0 leading-none"
          title={t("places.clear_compare_tooltip")}
        >
          ✕
        </button>
      </div>
    </div>
  );
}
