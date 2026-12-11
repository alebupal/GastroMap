"use client";

import { useState } from "react";
import { setPersonalRatingAction, savePrivateNotesAction } from "@/lib/actions/interactions";
import { enqueueOfflineMutation } from "@/lib/offlineQueue";
import { useToast } from "@/components/ui/Toast";
import { useT } from "@/lib/i18n/client";

interface PostVisitReminderCardProps {
  place: {
    id: string;
    name: string;
    city?: string | null;
    privateNotes?: string | null;
  };
  remainingCount: number;
  onRated: (placeId: string, rating: number, privateNotes?: string) => void;
  onDismiss: (placeId: string) => void;
  onDismissAll?: () => void;
  onFocusPlace?: (placeId: string) => void;
}

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function PostVisitReminderCard({
  place,
  remainingCount,
  onRated,
  onDismiss,
  onDismissAll,
  onFocusPlace,
}: PostVisitReminderCardProps) {
  const { t } = useT();
  const { toast } = useToast();
  const [savingScore, setSavingScore] = useState<number | null>(null);
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteText, setNoteText] = useState(place.privateNotes || "");

  async function handleQuickRate(score: number) {
    if (savingScore !== null) return;
    setSavingScore(score);
    const trimmedNote = noteText.trim();
    let savedOffline = false;

    try {
      const res = await setPersonalRatingAction(place.id, score);
      if (res.error) {
        toast(res.error, { kind: "error" });
        setSavingScore(null);
        return;
      }
      if (showNoteInput && trimmedNote) {
        await savePrivateNotesAction(place.id, trimmedNote);
      }
    } catch {
      savedOffline = true;
      await enqueueOfflineMutation({
        type: "save_personal_notes",
        placeId: place.id,
        rating: score,
        notes: showNoteInput && trimmedNote ? trimmedNote : place.privateNotes || "",
      });
    }

    onRated(place.id, score, showNoteInput && trimmedNote ? trimmedNote : undefined);
    setSavingScore(null);
    setShowNoteInput(false);
    setNoteText("");
    toast(
      savedOffline
        ? t("post_visit.saved_offline", { name: place.name, score })
        : t("post_visit.saved_toast", { name: place.name, score }),
      { kind: savedOffline ? "info" : "success" }
    );
  }

  return (
    <div className="rounded-2xl border border-amber-200/90 dark:border-amber-800/50 bg-gradient-to-r from-amber-50/90 via-orange-50/50 to-white dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-900 p-3 sm:px-4 shadow-2xs space-y-2.5 animate-in fade-in duration-200">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
            <span className="material-symbols-outlined text-[17px] leading-none">rate_review</span>
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                {t("post_visit.title", { name: place.name })}
              </p>
              {remainingCount > 1 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                  1 / {remainingCount}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              {place.city ? `${place.city} · ` : ""}
              {t("post_visit.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {remainingCount > 1 && onDismissAll && (
            <button
              type="button"
              onClick={onDismissAll}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-slate-800 transition cursor-pointer"
              title={t("post_visit.dismiss_all_tooltip", { count: remainingCount })}
            >
              {t("post_visit.dismiss_all")}
            </button>
          )}
          {onFocusPlace && (
            <button
              type="button"
              onClick={() => onFocusPlace(place.id)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-amber-100/70 dark:hover:bg-slate-800 transition cursor-pointer"
              title={t("post_visit.view_place")}
            >
              {t("post_visit.view_place")}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDismiss(place.id)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            aria-label={t("post_visit.dismiss")}
            title={t("post_visit.dismiss")}
          >
            <span className="material-symbols-outlined text-base leading-none block">close</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {SCORES.map((score) => (
          <button
            key={score}
            type="button"
            disabled={savingScore !== null}
            onClick={() => handleQuickRate(score)}
            aria-label={t("post_visit.rate_aria", { score })}
            className={`w-7 h-7 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
              score >= 8
                ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-600 hover:text-white"
                : score >= 5
                  ? "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-orange-600 hover:text-white hover:border-orange-600"
                  : "bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700/70 hover:bg-slate-600 hover:text-white"
            }`}
          >
            {savingScore === score ? "…" : score}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setShowNoteInput((v) => !v)}
          className="ml-auto px-2.5 py-1 rounded-lg text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-900/40 hover:bg-amber-200/70 dark:hover:bg-amber-900/60 transition cursor-pointer"
        >
          {showNoteInput ? t("common.close") : t("post_visit.add_note")}
        </button>
      </div>

      {showNoteInput && (
        <input
          type="text"
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder={t("post_visit.note_placeholder")}
          maxLength={280}
          className="w-full px-3 py-1.5 rounded-xl text-base sm:text-xs bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-800/60 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
        />
      )}
    </div>
  );
}
