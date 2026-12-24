"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

export function AndroidBackToLocalBanner() {
  const { t } = useT();
  const [isAndroidApp, setIsAndroidApp] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
      GastroMapStatusBar?: unknown;
    };
    setIsAndroidApp(
      Boolean(win.Capacitor?.isNativePlatform?.() || win.GastroMapStatusBar)
    );
  }, []);

  if (!isAndroidApp) return null;

  return (
    <button
      type="button"
      onClick={() => {
        window.location.href = "https://localhost/?switchMode=1";
      }}
      className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-900/50 border border-orange-200/80 dark:border-orange-800/60 text-xs font-bold text-orange-800 dark:text-orange-200 transition cursor-pointer"
    >
      <span className="inline-flex items-center gap-2">
        <span className="material-symbols-outlined text-base leading-none text-orange-600">
          smartphone
        </span>
        <span>{t("android_mode.switch_mode_btn")}</span>
      </span>
      <span className="material-symbols-outlined text-base leading-none text-orange-600">
        swap_horiz
      </span>
    </button>
  );
}
