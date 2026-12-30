"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { logoutAction } from "@/lib/actions/auth";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { DraggableSheet } from "@/components/ui/BottomSheet";
import { useT } from "@/lib/i18n/client";

interface AdminUserMenuProps {
  currentUser: {
    id: string;
    name: string;
    username?: string | null;
    email: string;
    role: string;
  };
  badgeLabel: string;
  roleLabel: string;
}

export function AdminUserMenu({
  currentUser,
  badgeLabel,
  roleLabel,
}: AdminUserMenuProps) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  async function handleClearCache() {
    if (!confirmClearCache) {
      setConfirmClearCache(true);
      return;
    }
    setClearingCache(true);
    try {
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if (typeof caches !== "undefined") {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } finally {
      window.location.reload();
    }
  }

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    if (!open) {
      setConfirmClearCache(false);
      return;
    }
    function onPointerDown(e: MouseEvent) {
      if (isMobile) return;
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, isMobile]);

  const displayUsername = currentUser.username || currentUser.name;

  const menuContent = (
    <>
      <div className="p-3 sm:p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-sm sm:text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
              @{displayUsername}
            </span>
            <span className="text-[10px] sm:text-[9px] font-black px-1.5 py-0.5 rounded bg-violet-600 text-white uppercase tracking-wider shrink-0">
              {roleLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t("common.close")}
            title={t("common.close")}
            className="sm:hidden p-1 -mr-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px] leading-none">close</span>
          </button>
        </div>
        <p className="text-xs sm:text-[11px] text-slate-400 truncate mt-0.5">
          {currentUser.email}
        </p>
      </div>

      <div className="sm:hidden flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
        <ThemeToggle showLabels className="flex-1" />
        <LanguageSelector />
      </div>

      <div className="pt-1 space-y-0.5">
        <Link
          href="/"
          onClick={() => setOpen(false)}
          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
        >
          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
            map
          </span>
          <span>{t("ui.view_explorer")}</span>
        </Link>

        {currentUser.role === "admin" && (
          <Link
            href="/admin"
            onClick={() => setOpen(false)}
            className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
          >
            <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-orange-600 dark:text-orange-400">
              admin_panel_settings
            </span>
            <span>{t("nav.admin")}</span>
          </Link>
        )}

        <Link
          href="/?open=lists"
          onClick={() => setOpen(false)}
          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
        >
          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
            bookmarks
          </span>
          <span>{t("lists.menu_label")}</span>
        </Link>

        <Link
          href="/explore"
          onClick={() => setOpen(false)}
          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
        >
          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
            travel_explore
          </span>
          <span>{t("explore.menu_label")}</span>
        </Link>

        <Link
          href="/?open=groups"
          onClick={() => setOpen(false)}
          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
        >
          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
            group
          </span>
          <span>{t("nav.my_groups")}</span>
        </Link>

        <Link
          href="/?open=stats"
          onClick={() => setOpen(false)}
          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
        >
          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
            bar_chart
          </span>
          <span>{t("nav.my_stats")}</span>
        </Link>

      </div>

      <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
        <Link
          href="/docs"
          onClick={() => setOpen(false)}
          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
        >
          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
            menu_book
          </span>
          <span>{t("nav.documentation")}</span>
        </Link>

        <a
          href="https://www.paypal.me/alebupal"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setOpen(false)}
          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/35 font-semibold transition text-left group"
        >
          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-amber-500">
            volunteer_activism
          </span>
          <span>{t("nav.donate_paypal")}</span>
        </a>
      </div>

      <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
        <Link
          href="/?open=profile"
          onClick={() => setOpen(false)}
          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
        >
          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
            manage_accounts
          </span>
          <span>{t("nav.profile")}</span>
        </Link>

        <button
          type="button"
          disabled={clearingCache}
          onClick={() => void handleClearCache()}
          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400">
            cleaning_services
          </span>
          <span>
            {clearingCache
              ? t("common.loading")
              : confirmClearCache
                ? t("nav.clear_cache_tap_confirm")
                : t("nav.clear_cache")}
          </span>
        </button>

        <form action={logoutAction}>
          <button
            type="submit"
            className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold transition cursor-pointer text-left"
          >
            <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none">
              logout
            </span>
            <span>{t("nav.logout")}</span>
          </button>
        </form>
      </div>
    </>
  );

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1.5 p-1 pl-1 pr-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
        aria-label={t("nav.profile")}
        aria-expanded={open}
      >
        <div className="relative">
          <div className="w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-950/80 text-orange-900 dark:text-orange-200 font-bold text-xs flex items-center justify-center shadow-xs border border-orange-200 dark:border-orange-800">
            {displayUsername.charAt(0).toUpperCase()}
          </div>
          <span className="absolute -bottom-1 -right-1 px-1 rounded-full bg-violet-600 text-white text-[8px] leading-tight font-black uppercase tracking-wider">
            {badgeLabel}
          </span>
        </div>
        <span className="material-symbols-outlined text-sm text-slate-400">
          {open ? "expand_less" : "expand_more"}
        </span>
      </button>

      {open &&
        (isMobile && typeof document !== "undefined" ? (
          createPortal(
            <DraggableSheet
              onClose={() => setOpen(false)}
              backdropClassName="fixed inset-0 z-[1190] bg-slate-950/60 backdrop-blur-[2px] gm-backdrop-in"
              panelClassName="fixed inset-x-0 bottom-0 z-[1200] max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-1 space-y-2 gm-sheet-in"
              role="dialog"
              ariaModal={true}
              ariaLabel={t("nav.profile")}
            >
              {menuContent}
            </DraggableSheet>,
            document.body
          )
        ) : (
          <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl dark:shadow-2xl z-50 p-2 space-y-1 gm-popover-in">
            {menuContent}
          </div>
        ))}
    </div>
  );
}
