"use client";

import { useT } from "@/lib/i18n/client";

interface ExplorerRadiusBarProps {
  radiusKm: number | null;
  onSelectRadius: (km: number | null) => void;
}

export function ExplorerRadiusBar({
  radiusKm,
  onSelectRadius,
}: ExplorerRadiusBarProps) {
  const { t } = useT();

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
      <span className="text-[11px] font-bold text-slate-400 shrink-0">
        {t("places.radius_label")}
      </span>
      {[
        { label: t("places.all"), val: null },
        { label: "1 km", val: 1 },
        { label: "2 km", val: 2 },
        { label: "5 km", val: 5 },
        { label: "10 km", val: 10 },
        { label: "25 km", val: 25 },
      ].map((r) => {
        const isSelected = radiusKm === r.val;
        return (
          <button
            key={r.label}
            type="button"
            onClick={() => onSelectRadius(r.val)}
            className={`px-2.5 py-1 rounded-full font-semibold shrink-0 transition cursor-pointer text-xs ${
              isSelected
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
            }`}
          >
            {r.label}
          </button>
        );
      })}
    </div>
  );
}
