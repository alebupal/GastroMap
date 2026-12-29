"use client";

import { useT } from "@/lib/i18n/client";
import { LinkifiedText } from "@/components/ui/LinkifiedText";

interface PlaceCardDetailsProps {
  dishes?: Array<{ id: string; name: string; normalizedName: string; votesCount: number }>;
  publicNotes?: string | null;
  privateNotes?: string | null;
  onOpenComments: () => void;
}

export function PlaceCardDetails({
  dishes,
  publicNotes,
  privateNotes,
  onOpenComments,
}: PlaceCardDetailsProps) {
  const { t } = useT();

  return (
    <>
      {dishes && dishes.length > 0 && (
        <div className="mt-1.5 mb-2.5 flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenComments();
            }}
            className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-orange-50/90 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60 text-slate-800 dark:text-slate-100 hover:bg-orange-100 dark:hover:bg-orange-950/70 text-[11px] font-bold transition cursor-pointer max-w-full"
            title={t("dishes.title")}
          >
            <span
              className="material-symbols-outlined text-orange-600 dark:text-orange-400 leading-none shrink-0"
              style={{ fontSize: "14px" }}
            >
              restaurant_menu
            </span>
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-orange-700 dark:text-orange-300 shrink-0">
              {t("dishes.title")}:
            </span>
            <span className="truncate max-w-[180px] sm:max-w-[230px]">{dishes[0].name}</span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-extrabold leading-none shrink-0">
              <span
                className="material-symbols-outlined leading-none"
                style={{ fontSize: "11px", fontVariationSettings: "'FILL' 1" }}
              >
                thumb_up
              </span>
              <span>{dishes[0].votesCount}</span>
            </span>
            {dishes.length > 1 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 leading-none shrink-0">
                +{dishes.length - 1} {t("dishes.more_short")}
              </span>
            )}
          </button>
        </div>
      )}

      {publicNotes && (
        <p className="mt-2 text-xs text-slate-700 dark:text-slate-300 italic bg-amber-50/60 dark:bg-slate-800/40 p-2.5 rounded-xl border-l-2 border-orange-500/80">
          «<LinkifiedText text={publicNotes} />»
        </p>
      )}

      {privateNotes && (
        <div className="mt-2 text-xs text-amber-900 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/40 flex items-start justify-between gap-2">
          <span className="italic inline-flex items-start gap-1">
            <span className="material-symbols-outlined text-[14px] leading-none mt-0.5 text-amber-600 dark:text-amber-400 shrink-0">
              lock
            </span>
            <span>
              <LinkifiedText text={privateNotes} />
            </span>
          </span>
          <button
            type="button"
            onClick={onOpenComments}
            className="text-[10px] text-amber-700 dark:text-amber-400 font-bold hover:underline shrink-0 cursor-pointer"
          >
            {t("common.edit")}
          </button>
        </div>
      )}
    </>
  );
}
