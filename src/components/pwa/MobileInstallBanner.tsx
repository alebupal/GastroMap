"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useAppMode } from "@/lib/app-mode";

const DISMISS_KEY = "gastromap_mobile_install_dismissed";
const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.alebupal.gastromap";

type Platform = "ios" | "android" | null;

function detectMobileWebPlatform(): Platform {
  if (typeof window === "undefined") return null;

  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
    GastroMapStatusBar?: unknown;
  };
  // Nunca mostrar dentro de la app nativa Android ni su WebView
  if (win.Capacitor?.isNativePlatform?.() || win.GastroMapStatusBar) return null;

  // Nunca mostrar si ya está instalada como PWA (modo standalone)
  const nav = navigator as Navigator & { standalone?: boolean };
  if (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    nav.standalone === true
  ) {
    return null;
  }

  // No distraer al usuario en páginas de registro o aceptación de invitación
  const path = window.location.pathname || "";
  if (path.startsWith("/invite/") || path.startsWith("/groups/join/")) {
    return null;
  }

  try {
    if (localStorage.getItem(DISMISS_KEY) === "1") return null;
  } catch {
    /* Silencioso */
  }

  const ua = navigator.userAgent || "";
  if (/Android/i.test(ua)) return "android";

  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (isIos) return "ios";

  return null;
}

export function MobileInstallBanner() {
  const { t } = useT();
  const { isLocal } = useAppMode();
  const [platform, setPlatform] = useState<Platform>(null);

  useEffect(() => {
    if (isLocal) return;
    setPlatform(detectMobileWebPlatform());
  }, [isLocal]);

  if (isLocal || !platform) return null;

  function handleDismiss() {
    setPlatform(null);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* Silencioso */
    }
  }

  return (
    <div
      className="w-full mt-2.5 mb-3 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-orange-50 via-amber-50/70 to-white dark:from-orange-950/40 dark:via-slate-900 dark:to-slate-900 border border-orange-200/80 dark:border-orange-900/50 flex items-center justify-between gap-2.5 text-xs shadow-xs gm-panel-reveal"
      role="region"
      aria-label={t(
        platform === "ios"
          ? "nav.install_banner_ios_title"
          : "nav.install_banner_android_title"
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className="w-8 h-8 rounded-xl bg-orange-100/90 dark:bg-orange-950/70 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-[18px] leading-none">
            {platform === "ios" ? "ios_share" : "android"}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-extrabold text-slate-900 dark:text-slate-100 leading-tight truncate">
            {t(
              platform === "ios"
                ? "nav.install_banner_ios_title"
                : "nav.install_banner_android_title"
            )}
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug mt-0.5">
            {t(
              platform === "ios"
                ? "nav.install_banner_ios_desc"
                : "nav.install_banner_android_desc"
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {platform === "android" && (
          <a
            href={PLAY_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold transition whitespace-nowrap shadow-2xs"
          >
            <span className="material-symbols-outlined text-[14px] leading-none">
              download
            </span>
            <span>{t("nav.install_banner_play_cta")}</span>
          </a>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={t("common.close")}
          title={t("common.close")}
          className="p-1 rounded-full text-slate-400 hover:text-orange-700 dark:hover:text-orange-300 hover:bg-orange-100/70 dark:hover:bg-orange-950/60 transition shrink-0 cursor-pointer inline-flex items-center justify-center"
        >
          <span className="material-symbols-outlined text-[16px] leading-none">close</span>
        </button>
      </div>
    </div>
  );
}
