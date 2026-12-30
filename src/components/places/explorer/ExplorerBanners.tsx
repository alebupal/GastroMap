"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import { useAppMode } from "@/lib/app-mode";
import type { PlaceWithDetails } from "@/lib/actions/places";
import { APP_VERSION } from "@/lib/version";
import { LATEST_RELEASE_HIGHLIGHT } from "@/lib/whats-new";
import { PostVisitReminderCard } from "../PostVisitReminderCard";

interface ExplorerBannersProps {
  workspaceMode: "group" | "personal" | "all";
  activeSpaceName?: string | null;
  placesCount: number;
  showOnboardingBanner: boolean;
  showWhatsNewBanner: boolean;
  showMoreMenuTip: boolean;
  postVisitReminder: {
    target: PlaceWithDetails;
    remainingCount: number;
  } | null;
  onDismissOnboarding: () => void;
  onDismissWhatsNew: () => void;
  onDismissMoreMenuTip: () => void;
  onPostVisitRated: (placeId: string, score: number, notes?: string) => void;
  onDismissPostVisit: (placeId: string) => void;
  onDismissAllPostVisit: () => void;
  onFocusPlace: (placeId: string) => void;
}

export function ExplorerBanners({
  workspaceMode,
  activeSpaceName,
  placesCount,
  showOnboardingBanner,
  showWhatsNewBanner,
  showMoreMenuTip,
  postVisitReminder,
  onDismissOnboarding,
  onDismissWhatsNew,
  onDismissMoreMenuTip,
  onPostVisitRated,
  onDismissPostVisit,
  onDismissAllPostVisit,
  onFocusPlace,
}: ExplorerBannersProps) {
  const { t, locale } = useT();
  const { canUsePolls } = useAppMode();

  return (
    <>
      {showOnboardingBanner && (
        <div className="p-3.5 sm:px-4 rounded-2xl bg-gradient-to-r from-orange-50 via-amber-50/70 to-white dark:from-orange-950/40 dark:via-slate-900 dark:to-slate-900 border border-orange-200/80 dark:border-orange-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs">
          <div className="flex items-start gap-2.5 w-full sm:w-auto flex-1 min-w-0">
            <span className="text-lg leading-none shrink-0 mt-0.5">👋</span>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold text-slate-900 dark:text-slate-100 break-words leading-snug">
                {workspaceMode === "group" && activeSpaceName
                  ? t("spaces.onboarding_group_title", { space: activeSpaceName })
                  : workspaceMode === "personal"
                  ? t("spaces.onboarding_personal_title")
                  : t("spaces.onboarding_all_title")}
              </p>
              <p className="text-[11.5px] sm:text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed break-words">
                {workspaceMode === "group" && activeSpaceName
                  ? t("spaces.onboarding_group_desc")
                  : workspaceMode === "personal"
                  ? t("spaces.onboarding_personal_desc")
                  : t("spaces.onboarding_all_desc")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("gastromap:open-quick-guide"))}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-full bg-white dark:bg-slate-800 hover:bg-orange-50 dark:hover:bg-slate-700 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
            >
              ❓ {t("help.quick_guide_btn")}
            </button>
            <button
              type="button"
              onClick={onDismissOnboarding}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
            >
              {t("spaces.onboarding_dismiss")}
            </button>
          </div>
        </div>
      )}

      {showWhatsNewBanner && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-orange-50 via-amber-50/70 to-white dark:from-orange-950/40 dark:via-slate-900 dark:to-slate-900 border border-orange-200/80 dark:border-orange-900/50 text-[11.5px] text-slate-700 dark:text-slate-200 shadow-xs">
          <div className="flex items-start gap-2 min-w-0">
            <span className="material-symbols-outlined text-base text-orange-600 dark:text-orange-400 leading-none shrink-0 mt-0.5">
              new_releases
            </span>
            <p className="leading-snug min-w-0">
              <strong className="font-extrabold text-slate-900 dark:text-slate-100 mr-1.5">
                {t("help.whats_new_title", { version: APP_VERSION })}
              </strong>
              <span>{LATEST_RELEASE_HIGHLIGHT.summary[locale]}</span>{" "}
              <Link
                href="/docs?tab=changelog"
                className="font-bold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
              >
                {t("help.whats_new_changelog")} →
              </Link>
            </p>
          </div>
          <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
            <button
              type="button"
              onClick={() => {
                onDismissWhatsNew();
                try {
                  localStorage.setItem("gastromap_whats_new_seen_version", APP_VERSION);
                } catch {
                  /* Silencioso */
                }
              }}
              className="px-3 py-1 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold transition cursor-pointer"
            >
              {t("help.whats_new_dismiss")}
            </button>
            <button
              type="button"
              onClick={() => {
                onDismissWhatsNew();
                try {
                  localStorage.setItem("gastromap_whats_new_seen_version", APP_VERSION);
                } catch {
                  /* Silencioso */
                }
              }}
              aria-label={t("common.close")}
              title={t("common.close")}
              className="p-1 rounded-full text-slate-400 hover:text-orange-700 dark:hover:text-orange-300 hover:bg-orange-100/70 dark:hover:bg-orange-950/60 transition cursor-pointer inline-flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[16px] leading-none">close</span>
            </button>
          </div>
        </div>
      )}

      {!showOnboardingBanner && !showWhatsNewBanner && showMoreMenuTip && placesCount >= 5 && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-gradient-to-r from-orange-50 via-amber-50/70 to-white dark:from-orange-950/40 dark:via-slate-900 dark:to-slate-900 border border-orange-200/80 dark:border-orange-900/50 text-[11px] text-slate-700 dark:text-slate-200 shadow-xs">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-sm text-orange-600 dark:text-orange-400 leading-none shrink-0">
              tips_and_updates
            </span>
            <span className="truncate">
              {t(canUsePolls ? "places.tip_more_menu" : "places.tip_more_menu_local")}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              onDismissMoreMenuTip();
              try {
                localStorage.setItem("gastromap_tip_more_dismissed", "1");
              } catch {
                /* Silencioso */
              }
            }}
            aria-label={t("common.close")}
            title={t("common.close")}
            className="p-1 rounded-full text-slate-400 hover:text-orange-700 dark:hover:text-orange-300 hover:bg-orange-100/70 dark:hover:bg-orange-950/60 transition shrink-0 cursor-pointer inline-flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[16px] leading-none">close</span>
          </button>
        </div>
      )}

      {postVisitReminder && (
        <PostVisitReminderCard
          place={postVisitReminder.target}
          remainingCount={postVisitReminder.remainingCount}
          onRated={onPostVisitRated}
          onDismiss={onDismissPostVisit}
          onDismissAll={onDismissAllPostVisit}
          onFocusPlace={onFocusPlace}
        />
      )}
    </>
  );
}
