"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";
import {
  buildPlaceCalendarLocation,
  downloadIcsFile,
  generatePlaceIcsEvent,
} from "@/lib/calendar";
import { getMapsHref } from "@/lib/maps";

export interface CalendarPlaceTarget {
  name: string;
  city?: string | null;
  address?: string | null;
  googleMapsUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  notes?: string | null;
}

interface AddToCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  place: CalendarPlaceTarget;
  defaultTitle?: string;
}

function getSmartDefaults() {
  const now = new Date();
  const baseDate = new Date(now);
  if (now.getHours() >= 22) {
    baseDate.setDate(baseDate.getDate() + 1);
  }
  const yyyy = baseDate.getFullYear();
  const mm = String(baseDate.getMonth() + 1).padStart(2, "0");
  const dd = String(baseDate.getDate()).padStart(2, "0");
  const defaultTime = now.getHours() < 13 ? "14:00" : "21:00";
  return {
    dateStr: `${yyyy}-${mm}-${dd}`,
    timeStr: defaultTime,
  };
}

export function AddToCalendarModal({
  isOpen,
  onClose,
  place,
  defaultTitle,
}: AddToCalendarModalProps) {
  const { t } = useT();
  const { toast } = useToast();
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });

  const [title, setTitle] = useState(defaultTitle || `🍽️ ${place.name}`);
  const [dateStr, setDateStr] = useState(() => getSmartDefaults().dateStr);
  const [timeStr, setTimeStr] = useState(() => getSmartDefaults().timeStr);
  const [durationMinutes, setDurationMinutes] = useState<number>(120);
  const [extraNotes, setExtraNotes] = useState(place.notes || "");

  useEffect(() => {
    if (!isOpen) return;
    const defaults = getSmartDefaults();
    setTitle(defaultTitle || `🍽️ ${place.name}`);
    setDateStr(defaults.dateStr);
    setTimeStr(defaults.timeStr);
    setDurationMinutes(120);
    setExtraNotes(place.notes || "");
  }, [isOpen, place.name, place.notes, defaultTitle]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  function handleDownload(e: React.FormEvent) {
    e.preventDefault();
    const [y, m, d] = dateStr.split("-").map(Number);
    const [hh, min] = timeStr.split(":").map(Number);
    if (!y || !m || !d || !Number.isFinite(hh) || !Number.isFinite(min)) {
      return;
    }

    const startDate = new Date(y, m - 1, d, hh, min, 0);
    const mapsUrl = getMapsHref({
      googleMapsUrl: place.googleMapsUrl,
      latitude: place.latitude,
      longitude: place.longitude,
    });
    const location = buildPlaceCalendarLocation(place);
    const ics = generatePlaceIcsEvent({
      title: title.trim() || place.name,
      startDate,
      durationMinutes,
      location,
      description: extraNotes.trim() || null,
      url: mapsUrl,
    });

    downloadIcsFile(`gastromap-${place.name}`, ics);
    toast(t("calendar.downloaded_toast"), { kind: "success" });
    onClose();
  }

  const timePresets = [
    { label: t("calendar.preset_lunch"), value: "14:00" },
    { label: t("calendar.preset_evening"), value: "18:00" },
    { label: t("calendar.preset_dinner"), value: "21:00" },
  ];

  const durationOptions = [
    { label: "1h", minutes: 60 },
    { label: "1h 30m", minutes: 90 },
    { label: "2h", minutes: 120 },
    { label: "3h", minutes: 180 },
  ];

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
        className="w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 flex flex-col max-h-[92dvh] overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />

        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-lg leading-none">
                calendar_add_on
              </span>
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100 truncate">
                {t("calendar.modal_title")}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {place.name}
                {place.city ? ` • ${place.city}` : ""}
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
          onSubmit={handleDownload}
          className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 overflow-y-auto space-y-4"
        >
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {t("calendar.event_title")}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              className="w-full px-3.5 py-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {t("calendar.date_label")}
              </label>
              <input
                type="date"
                required
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full px-3 py-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {t("calendar.time_label")}
              </label>
              <input
                type="time"
                required
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                className="w-full px-3 py-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {timePresets.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => setTimeStr(preset.value)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                  timeStr === preset.value
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-[#f8f9ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              {t("calendar.duration_label")}
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {durationOptions.map((opt) => (
                <button
                  key={opt.minutes}
                  type="button"
                  onClick={() => setDurationMinutes(opt.minutes)}
                  className={`py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    durationMinutes === opt.minutes
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-[#f8f9ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              {t("calendar.notes_label")}
            </label>
            <textarea
              rows={2}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder={t("calendar.notes_placeholder")}
              className="w-full px-3.5 py-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 resize-y"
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
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm leading-none">
                download
              </span>
              <span>{t("calendar.download_btn")}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
