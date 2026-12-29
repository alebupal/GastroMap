"use client";

import { useT } from "@/lib/i18n/client";

interface ExplorerForYouBannerProps {
  hasSignals: boolean;
  topOccasionIds: string[];
  topTags: string[];
  topPrice: string | null;
  occasionMap: Record<string, { name: string; icon: string }>;
}

export function ExplorerForYouBanner({
  hasSignals,
  topOccasionIds,
  topTags,
  topPrice,
  occasionMap,
}: ExplorerForYouBannerProps) {
  const { t } = useT();

  return (
    <div className="px-3.5 py-2.5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/60 flex flex-wrap items-center gap-1.5 text-[11px] text-indigo-800 dark:text-indigo-200">
      <span className="material-symbols-outlined text-sm text-indigo-600 dark:text-indigo-400 leading-none">
        auto_awesome
      </span>
      {hasSignals ? (
        <>
          <span className="font-bold">{t("places.for_you_banner")}</span>
          {topOccasionIds.map((occId) => (
            <span
              key={occId}
              className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 border border-indigo-200/60 dark:border-indigo-800 font-semibold"
            >
              {occasionMap[occId]?.name || occId}
            </span>
          ))}
          {topTags.map((tg) => (
            <span
              key={tg}
              className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 border border-indigo-200/60 dark:border-indigo-800 font-semibold"
            >
              #{tg}
            </span>
          ))}
          {topPrice && (
            <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 border border-indigo-200/60 dark:border-indigo-800 font-semibold">
              {topPrice}
            </span>
          )}
        </>
      ) : (
        <span className="font-medium">{t("places.for_you_empty_hint")}</span>
      )}
    </div>
  );
}
