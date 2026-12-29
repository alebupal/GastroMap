"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";

interface ExplorerCustomPointBarProps {
  customMapPoint: { latitude: number; longitude: number };
  radiusKm: number | null;
  onSelectRadius: (km: number | null) => void;
  onClear: () => void;
}

export function ExplorerCustomPointBar({
  customMapPoint,
  radiusKm,
  onSelectRadius,
  onClear,
}: ExplorerCustomPointBarProps) {
  const { t } = useT();

  return (
    <div className="px-3 py-2 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-1.5 font-bold text-indigo-800 dark:text-indigo-200">
        <span className="material-symbols-outlined text-sm leading-none">gps_fixed</span>
        <span>{t("map.custom_point_label")}</span>
        <span className="text-[11px] font-normal opacity-80">
          · {t("map.custom_point_radius")}:
        </span>
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        {[0.5, 1, 2, 5, null].map((r) => (
          <button
            key={String(r)}
            type="button"
            onClick={() => onSelectRadius(r)}
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
              radiusKm === r
                ? "bg-indigo-600 text-white"
                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
            }`}
          >
            {r === null ? "∞" : r < 1 ? `${r * 1000} m` : `${r} km`}
          </button>
        ))}
        <Link
          href={`/new?lat=${customMapPoint.latitude.toFixed(6)}&lng=${customMapPoint.longitude.toFixed(6)}`}
          className="ml-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold transition"
        >
          <span className="material-symbols-outlined text-[13px] leading-none">
            add_location_alt
          </span>
          <span>{t("map.add_here_btn")}</span>
        </Link>
        <button
          type="button"
          onClick={onClear}
          className="ml-1 px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-[11px] font-bold cursor-pointer"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
