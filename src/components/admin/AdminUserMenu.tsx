"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { logoutAction } from "@/lib/actions/auth";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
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
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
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
  }, [open]);

  const displayUsername = currentUser.username || currentUser.name;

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

      {open && (
        <div className="absolute right-0 top-full mt-2 w-56 sm:w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl dark:shadow-2xl z-50 p-2 space-y-1 gm-popover-in">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                @{displayUsername}
              </span>
              <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-violet-600 text-white uppercase tracking-wider">
                {roleLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {currentUser.email}
            </p>
          </div>

          <div className="sm:hidden flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
            <ThemeToggle />
            <LanguageSelector />
          </div>

          <div className="pt-1 space-y-0.5 text-xs">
            <Link
              href="/"
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
            >
              <span className="material-symbols-outlined text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
                map
              </span>
              <span>{t("ui.view_explorer")}</span>
            </Link>

            {currentUser.role === "admin" && (
              <Link
                href="/admin"
                onClick={() => setOpen(false)}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
              >
                <span className="material-symbols-outlined text-[18px] leading-none text-orange-600 dark:text-orange-400">
                  admin_panel_settings
                </span>
                <span>{t("nav.admin")}</span>
              </Link>
            )}

            <Link
              href="/docs"
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition text-left group"
            >
              <span className="material-symbols-outlined text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
                menu_book
              </span>
              <span>{t("nav.documentation")}</span>
            </Link>
          </div>

          <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
            <form action={logoutAction}>
              <button
                type="submit"
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold transition cursor-pointer text-left text-xs"
              >
                <span className="material-symbols-outlined text-[18px] leading-none">
                  logout
                </span>
                <span>{t("nav.logout")}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
