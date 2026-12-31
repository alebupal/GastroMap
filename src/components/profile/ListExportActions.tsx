"use client";

import { useState } from "react";
import type { UserPlaceListSummary } from "@/lib/actions/lists";
import type { StoryTheme } from "@/lib/share-card-image";
import { useT } from "@/lib/i18n/client";
import { useAppMode } from "@/lib/app-mode";
import { SITE_URL } from "@/lib/site-config";

interface ListExportActionsProps {
  list: UserPlaceListSummary;
  busy: boolean;
  storyPickerOpen: boolean;
  onFilterOnMap: (list: UserPlaceListSummary) => void;
  onDownloadPdf: (list: UserPlaceListSummary) => void;
  onToggleStoryPicker: (listId: string) => void;
  onDownloadStoryPng: (list: UserPlaceListSummary, theme: StoryTheme) => void;
  onOpenTripCalendar: (list: UserPlaceListSummary) => void;
  onDownloadGastromap: (list: UserPlaceListSummary) => void;
  onCopyHashLink: (list: UserPlaceListSummary) => void;
}

export function ListExportActions({
  list,
  busy,
  storyPickerOpen,
  onFilterOnMap,
  onDownloadPdf,
  onToggleStoryPicker,
  onDownloadStoryPng,
  onOpenTripCalendar,
  onDownloadGastromap,
  onCopyHashLink,
}: ListExportActionsProps) {
  const { t } = useT();
  const { canSharePublicLinks } = useAppMode();
  const [showHashHelp, setShowHashHelp] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => onFilterOnMap(list)}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:border-orange-400 transition cursor-pointer disabled:opacity-40"
      >
        <span className="material-symbols-outlined text-sm leading-none">map</span>
        <span>{t("lists.filter_on_map_btn")}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => onDownloadPdf(list)}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:border-rose-400 transition cursor-pointer disabled:opacity-40"
      >
        <span className="material-symbols-outlined text-sm leading-none">picture_as_pdf</span>
        <span>{t("lists.download_pdf_btn")}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => onToggleStoryPicker(list.id)}
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold transition cursor-pointer disabled:opacity-40 ${
          storyPickerOpen
            ? "bg-orange-600 border-orange-600 text-white"
            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-orange-600 dark:text-orange-400 hover:border-orange-400"
        }`}
      >
        <span className="material-symbols-outlined text-sm leading-none">smartphone</span>
        <span>{t("lists.story_btn")}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => onOpenTripCalendar(list)}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:border-indigo-400 transition cursor-pointer disabled:opacity-40"
      >
        <span className="material-symbols-outlined text-sm leading-none">date_range</span>
        <span>{t("lists.export_trip_ics_btn")}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => onDownloadGastromap(list)}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:border-orange-400 transition cursor-pointer disabled:opacity-40"
      >
        <span className="material-symbols-outlined text-sm leading-none">data_object</span>
        <span>{t("lists.export_gastromap_btn")}</span>
      </button>
      {!canSharePublicLinks && (
        <>
          <div className="inline-flex items-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 transition">
            <button
              type="button"
              disabled={busy}
              onClick={() => onCopyHashLink(list)}
              title={t("lists.copy_hash_link_help")}
              className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 cursor-pointer disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-sm leading-none">link</span>
              <span>{t("lists.copy_hash_link_btn")}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHashHelp((v) => !v)}
              aria-expanded={showHashHelp}
              aria-label={t("lists.copy_hash_link_help")}
              title={t("lists.copy_hash_link_help")}
              className="pr-2 pl-0.5 py-1 text-emerald-600/70 hover:text-emerald-700 dark:text-emerald-400/70 dark:hover:text-emerald-300 cursor-pointer inline-flex items-center"
            >
              <span className="material-symbols-outlined text-[14px] leading-none">help</span>
            </button>
          </div>
          {showHashHelp && (
            <div className="w-full px-3 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 text-[11px] text-emerald-900 dark:text-emerald-200 leading-snug gm-panel-reveal">
              {t("lists.copy_hash_link_help")}
            </div>
          )}
          <p className="w-full pt-1.5 mt-0.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            <span className="material-symbols-outlined text-[13px] align-middle mr-1 text-orange-600 dark:text-orange-400 leading-none">
              info
            </span>
            <span>{t("lists.local_share_large_prefix")}</span>{" "}
            <button
              type="button"
              disabled={busy}
              onClick={() => onDownloadGastromap(list)}
              className="font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer disabled:opacity-40"
            >
              {t("lists.local_share_export_cta")}
            </button>
            <span>{t("lists.local_share_large_suffix")}</span>{" "}
            <a
              href={`${SITE_URL}/view.html`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
            >
              {t("lists.local_share_viewer_link")} →
            </a>
          </p>
        </>
      )}
      {storyPickerOpen && (
        <div className="w-full flex flex-wrap items-center gap-1.5 pt-1">
          {(
            [
              {
                id: "warm",
                label: t("lists.story_theme_warm"),
                cls: "bg-gradient-to-r from-orange-600 to-amber-700 text-white",
              },
              {
                id: "dark",
                label: t("lists.story_theme_dark"),
                cls: "bg-slate-900 text-white",
              },
              {
                id: "light",
                label: t("lists.story_theme_light"),
                cls: "bg-amber-50 text-slate-900 border border-amber-200",
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onDownloadStoryPng(list, opt.id)}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold shadow-xs hover:opacity-90 transition cursor-pointer ${opt.cls}`}
            >
              <span className="material-symbols-outlined text-xs leading-none">download</span>
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
