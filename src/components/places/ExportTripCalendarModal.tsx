"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";
import {
  downloadIcsFile,
  generateTripIcsCalendar,
  type TripCalendarItem,
} from "@/lib/calendar";

interface ExportTripCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  tripName: string;
  items: TripCalendarItem[];
}

function getTodayDateString(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function ExportTripCalendarModal({
  isOpen,
  onClose,
  tripName,
  items,
}: ExportTripCalendarModalProps) {
  const { t } = useT();
  const { toast } = useToast();
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });
  const [startDateStr, setStartDateStr] = useState(() => getTodayDateString());

  useEffect(() => {
    if (isOpen) {
      setStartDateStr(getTodayDateString());
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const dayCount = useMemo(() => {
    const distinct = new Set(
      items.map((it) => (it.dayLabel || "").trim()).filter(Boolean)
    );
    const hasUnassigned = items.some((it) => !(it.dayLabel || "").trim());
    return Math.max(1, distinct.size + (distinct.size > 0 && hasUnassigned ? 1 : 0));
  }, [items]);

  if (!isOpen || typeof document === "undefined") return null;

  function handleExport(e: React.FormEvent) {
    e.preventDefault();
    const [y, m, d] = startDateStr.split("-").map(Number);
    if (!y || !m || !d || items.length === 0) return;

    const startDate = new Date(y, m - 1, d, 0, 0, 0);
    const ics = generateTripIcsCalendar({
      tripName,
      startDate,
      items,
    });
    downloadIcsFile(`viaje-${tripName}`, ics);
    toast(t("calendar.trip_downloaded_toast"), { kind: "success" });
    onClose();
  }

  const modalContent = (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 !mt-0 z-[1300] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm gm-backdrop-in text-left"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 flex flex-col overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />

        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-lg leading-none">
                date_range
              </span>
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100 truncate">
                {t("calendar.trip_modal_title")}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {tripName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
            aria-label={t("common.close")}
          >
            <span className="material-symbols-outlined text-base leading-none">close</span>
          </button>
        </div>

        <form
          onSubmit={handleExport}
          className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4"
        >
          <div className="p-3 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-xs font-semibold text-slate-700 dark:text-slate-200">
            {t("calendar.trip_summary", {
              stops: items.length,
              days: dayCount,
            })}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              {t("calendar.trip_start_date")}
            </label>
            <input
              type="date"
              required
              value={startDateStr}
              onChange={(e) => setStartDateStr(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t("calendar.hint")}
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              disabled={items.length === 0}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition cursor-pointer disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-sm leading-none">
                download
              </span>
              <span>{t("calendar.trip_download_btn")}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
