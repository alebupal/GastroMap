"use client";

import { useT } from "@/lib/i18n/client";
import { buildNativeMapUrl } from "@/lib/app-capabilities";
import { safeExternalHref } from "@/lib/safe-url";
import type { PlaceWithDetails } from "@/lib/actions/places";

const MOBILE_PIN_PRICE_LABELS: Record<string, string> = {
  "€": "< 20 €",
  "€€": "20-30 €",
  "€€€": "30-40 €",
  "€€€€": "> 40 €",
  "???": "???",
};

const MOBILE_PIN_PRICE_STYLES: Record<string, string> = {
  "€": "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  "€€": "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
  "€€€": "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  "€€€€": "bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300",
  "???": "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

interface ExplorerMobileMapCardProps {
  selectedPlace: PlaceWithDetails;
  onClose: () => void;
  onViewDetails: (placeId: string) => void;
}

export function ExplorerMobileMapCard({
  selectedPlace,
  onClose,
  onViewDetails,
}: ExplorerMobileMapCardProps) {
  const { t } = useT();

  return (
    <div className="lg:hidden fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-3 right-3 z-[955] p-4 rounded-3xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-2xl backdrop-blur-md gm-slide-up">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                MOBILE_PIN_PRICE_STYLES[selectedPlace.priceRange] ||
                MOBILE_PIN_PRICE_STYLES["???"]
              }`}
            >
              {MOBILE_PIN_PRICE_LABELS[selectedPlace.priceRange] || selectedPlace.priceRange}
            </span>
            {selectedPlace.isFavorite && (
              <span className="material-symbols-outlined text-sm text-amber-500 leading-none">
                star
              </span>
            )}
            <span className="text-xs font-bold text-slate-500 truncate">
              {selectedPlace.city || ""}
            </span>
          </div>
          <h4 className="font-black text-slate-900 dark:text-slate-100 text-sm mt-1 truncate">
            {selectedPlace.name}
          </h4>
          {selectedPlace.address && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1">
              <span className="material-symbols-outlined text-xs text-orange-600 leading-none shrink-0">
                location_on
              </span>
              <span className="truncate">{selectedPlace.address}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 -mr-1.5 -mt-1.5 rounded-full inline-flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm cursor-pointer shrink-0 transition"
          aria-label={t("common.close")}
        >
          ✕
        </button>
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs">
        {selectedPlace.latitude != null && selectedPlace.longitude != null && (
          <a
            href={
              safeExternalHref(
                buildNativeMapUrl({
                  latitude: selectedPlace.latitude,
                  longitude: selectedPlace.longitude,
                  name: selectedPlace.name,
                  fallbackUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(String(selectedPlace.latitude))},${encodeURIComponent(String(selectedPlace.longitude))}`,
                }) ||
                  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(String(selectedPlace.latitude))},${encodeURIComponent(String(selectedPlace.longitude))}`
              ) || undefined
            }
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-bold text-center border border-blue-200 dark:border-blue-900/40"
          >
            <span className="material-symbols-outlined text-sm leading-none">directions</span>
            <span>{t("places.get_directions")}</span>
          </a>
        )}
        <button
          type="button"
          onClick={() => onViewDetails(selectedPlace.id)}
          className="flex-1 py-2 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-center shadow-sm cursor-pointer"
        >
          {t("places.view_details")}
        </button>
      </div>
    </div>
  );
}
