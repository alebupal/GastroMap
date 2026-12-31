"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import { logoutAction } from "@/lib/actions/auth";
import { switchActiveSpaceAction } from "@/lib/actions/groups";
import { getGroupPulseBadgeAction } from "@/lib/actions/activity";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { MobileInstallBanner } from "@/components/pwa/MobileInstallBanner";
import { GastroMapLogo, ChristmasHeaderDecor, isChristmasSeason } from "@/components/ui/GastroMapLogo";
import { MOBILE_NAV_EVENTS } from "@/components/layout/MobileBottomNav";
import { clearAppOfflineCache } from "@/lib/cache";
import { SITE_URL } from "@/lib/site-config";
import { useT } from "@/lib/i18n/client";
import { DraggableSheet } from "@/components/ui/BottomSheet";
import { useAppMode } from "@/lib/app-mode";
import type { ActiveWorkspace } from "@/lib/workspace";

const EditProfileModal = dynamic(() =>
  import("./EditProfileModal").then((m) => m.EditProfileModal)
);
const GroupsModal = dynamic(() =>
  import("./GroupsModal").then((m) => m.GroupsModal)
);
const ListsModal = dynamic(() =>
  import("./ListsModal").then((m) => m.ListsModal)
);
const StatsModal = dynamic(() =>
  import("@/components/stats/StatsModal").then((m) => m.StatsModal)
);
const QuickGuideModal = dynamic(() =>
  import("@/components/ui/QuickGuideModal").then((m) => m.QuickGuideModal)
);
const GroupActivityModal = dynamic(() =>
  import("@/components/groups/GroupActivityModal").then((m) => m.GroupActivityModal)
);
const AdFreeSubscriptionModal = dynamic(() =>
  import("@/components/mobile/AdFreeSubscriptionModal").then(
    (m) => m.AdFreeSubscriptionModal
  )
);

interface UserHeaderProps {
  currentUser: {
    id: string;
    username: string | null;
    name: string;
    email: string;
    role: string;
    locale?: string | null;
  };
  workspace?: ActiveWorkspace | null;
  exploreListsEnabled?: boolean;
}

export function UserHeader({
  currentUser,
  workspace,
  exploreListsEnabled = false,
}: UserHeaderProps) {
  const { t } = useT();
  const { isLocal, canUseGroups, canUseActivityFeed, canUseExplore, canUseAdmin } = useAppMode();
  const router = useRouter();
  const pathname = usePathname();
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isGroupsOpen, setIsGroupsOpen] = useState(false);
  const [isListsOpen, setIsListsOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isQuickGuideOpen, setIsQuickGuideOpen] = useState(false);
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const [isAdFreeModalOpen, setIsAdFreeModalOpen] = useState(false);
  const [isNativeAndroid] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
      .Capacitor;
    return Boolean(cap?.isNativePlatform?.());
  });
  const [isAdFree, setIsAdFree] = useState(false);
  const [hasUnreadActivity, setHasUnreadActivity] = useState(false);
  const [hasSeenGuide, setHasSeenGuide] = useState(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const [isSpaceMenuOpen, setIsSpaceMenuOpen] = useState(false);
  const [spaceSearch, setSpaceSearch] = useState("");
  const [switchingSpace, setSwitchingSpace] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<{
    hasUpdate: boolean;
    latestVersion: string;
    releaseUrl: string;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const spaceMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    if (typeof window !== "undefined" && window.innerWidth < 640) return;
    const updateMenuPos = () => {
      if (window.innerWidth < 640) return;
      const rect = menuRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMenuPos({
        top: Math.round(rect.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };
    updateMenuPos();
    window.addEventListener("resize", updateMenuPos);
    window.addEventListener("scroll", updateMenuPos, true);
    return () => {
      window.removeEventListener("resize", updateMenuPos);
      window.removeEventListener("scroll", updateMenuPos, true);
    };
  }, [isMenuOpen]);

  // Comprobar si hay actividad reciente sin leer en los grupos
  useEffect(() => {
    if (!canUseActivityFeed || !workspace || workspace.mode === "personal") {
      setHasUnreadActivity(false);
      return;
    }
    let active = true;
    getGroupPulseBadgeAction()
      .then((res) => {
        if (!active || !res.latestActivityAt) {
          if (active) setHasUnreadActivity(false);
          return;
        }
        try {
          const seenAt = localStorage.getItem("gastromap_activity_seen_at");
          const unread =
            !seenAt ||
            new Date(res.latestActivityAt).getTime() > new Date(seenAt).getTime();
          setHasUnreadActivity(unread);
        } catch {
          setHasUnreadActivity(false);
        }
      })
      .catch(() => {
        // Silencioso
      });
    return () => {
      active = false;
    };
  }, [workspace?.mode, workspace?.groupId]);

  // Comprobar si hay nueva versión publicada en GitHub (solo en modo servidor)
  useEffect(() => {
    if (isLocal) return;
    let active = true;
    fetch("/api/version")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.hasUpdate && data?.latestVersion) {
          setUpdateInfo({
            hasUpdate: true,
            latestVersion: data.latestVersion,
            releaseUrl: data.releaseUrl || "https://github.com/alebupal/GastroMap/releases",
          });
        }
      })
      .catch(() => {
        // Silencioso si no hay conexión
      });
    return () => {
      active = false;
    };
  }, [isLocal]);

  const displayUsername = currentUser.username || currentUser.name.toLowerCase().replace(/\s+/g, "");

  const openQuickGuide = () => {
    setIsQuickGuideOpen(true);
    setHasSeenGuide(true);
    try {
      localStorage.setItem("gastromap_guide_seen", "1");
    } catch {
      // Ignorar si storage está bloqueado
    }
  };

  useEffect(() => {
    try {
      setHasSeenGuide(localStorage.getItem("gastromap_guide_seen") === "1");
    } catch {
      setHasSeenGuide(true);
    }
    const onOpenGuide = () => openQuickGuide();
    window.addEventListener("gastromap:open-quick-guide", onOpenGuide);
    return () => window.removeEventListener("gastromap:open-quick-guide", onOpenGuide);
  }, []);

  const [isAndroidAppWebView] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const win = window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
      GastroMapStatusBar?: unknown;
    };
    return Boolean(win.Capacitor?.isNativePlatform?.() || win.GastroMapStatusBar);
  });

  const [isAndroidBrowser] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const win = window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
      GastroMapStatusBar?: unknown;
    };
    if (win.Capacitor?.isNativePlatform?.() || win.GastroMapStatusBar) return false;
    return /Android/i.test(navigator.userAgent);
  });

  // Escuchar eventos de la barra inferior móvil (Estadísticas y Menú) y ?openLists=1
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const openParam = params.get("open");
      if (params.get("openLists") === "1" || openParam === "lists") {
        setIsListsOpen(true);
        params.delete("openLists");
        params.delete("open");
      } else if (openParam === "groups") {
        setIsGroupsOpen(true);
        params.delete("open");
      } else if (openParam === "stats") {
        setIsStatsOpen(true);
        params.delete("open");
      } else if (openParam === "profile") {
        setIsEditProfileOpen(true);
        params.delete("open");
      }
      if (openParam || window.location.search.includes("openLists=1")) {
        const qs = params.toString();
        window.history.replaceState(
          null,
          "",
          qs ? `${window.location.pathname}?${qs}` : window.location.pathname
        );
      }
    }
    function handleOpenLists() {
      setIsListsOpen(true);
    }
    function handleOpenStats() {
      setIsStatsOpen(true);
    }
    function handleOpenMenu() {
      setIsMenuOpen((prev) => !prev);
    }
    window.addEventListener(MOBILE_NAV_EVENTS.OPEN_LISTS, handleOpenLists);
    window.addEventListener(MOBILE_NAV_EVENTS.OPEN_STATS, handleOpenStats);
    window.addEventListener(MOBILE_NAV_EVENTS.OPEN_MENU, handleOpenMenu);
    return () => {
      window.removeEventListener(MOBILE_NAV_EVENTS.OPEN_LISTS, handleOpenLists);
      window.removeEventListener(MOBILE_NAV_EVENTS.OPEN_STATS, handleOpenStats);
      window.removeEventListener(MOBILE_NAV_EVENTS.OPEN_MENU, handleOpenMenu);
    };
  }, []);

  // Cerrar el menú desplegable al hacer click fuera o pulsar Escape
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const targetEl = event.target as HTMLElement | null;
      if (targetEl?.closest?.('[data-mobile-menu-trigger="true"]')) {
        return;
      }
      const inMenu =
        (menuRef.current && menuRef.current.contains(event.target as Node)) ||
        (menuPanelRef.current && menuPanelRef.current.contains(event.target as Node));
      if (!inMenu) {
        setIsMenuOpen(false);
        setConfirmClearCache(false);
      }
      if (spaceMenuRef.current && !spaceMenuRef.current.contains(event.target as Node)) {
        setIsSpaceMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
        setIsSpaceMenuOpen(false);
      }
    }
    if (isMenuOpen || isSpaceMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen, isSpaceMenuOpen]);

  async function handleSelectSpace(target: string) {
    setIsSpaceMenuOpen(false);
    setSwitchingSpace(true);
    await switchActiveSpaceAction(target);
    setSwitchingSpace(false);
    router.refresh();
  }

  return (
    <>
      <MobileInstallBanner />
      <header className={`relative z-[1050] w-full flex items-center justify-between ${isChristmasSeason() ? "pt-3 pb-1.5 sm:pt-3.5 sm:pb-2 mb-4" : "py-1.5 sm:py-2 mb-2"} border-b border-slate-200/60 dark:border-slate-800/80 gap-2 sm:gap-3`}>
        <ChristmasHeaderDecor />
        {/* Brand / Logo + Selector rápido de Espacio / Grupo (v2) */}
        <div className="relative z-20 flex items-center gap-2 sm:gap-3 min-w-0">
          <Link href="/" className="flex items-center group shrink-0">
            <GastroMapLogo
              seasonal
              iconClassName="w-8 h-8 sm:w-9 sm:h-9 group-hover:scale-105 transition-transform"
              textClassName="hidden xs:inline sm:inline text-base sm:text-xl"
            />
          </Link>

          {workspace && !isLocal && (
            <div className="relative flex-1 min-w-0" ref={spaceMenuRef}>
              <button
                type="button"
                disabled={switchingSpace || !canUseGroups}
                onClick={() => {
                  if (!canUseGroups) return;
                  setIsSpaceMenuOpen((prev) => !prev);
                }}
                aria-expanded={isSpaceMenuOpen}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-full bg-[#f2f3ff] hover:bg-slate-200/80 dark:bg-slate-800/90 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 transition cursor-pointer max-w-full sm:max-w-[300px] shadow-2xs"
                title={t("spaces.switcher_tooltip")}
              >
                <span className="text-sm leading-none shrink-0">
                  {workspace.mode === "group" && workspace.group
                    ? workspace.group.icon
                    : workspace.mode === "all"
                      ? "🌍"
                      : "🏠"}
                </span>
                <span className="truncate">
                  {workspace.mode === "group" && workspace.group
                    ? workspace.group.name
                    : workspace.mode === "all"
                      ? t("spaces.all_my_places")
                      : t("spaces.personal_map")}
                </span>
                <span className="material-symbols-outlined text-sm text-slate-400 shrink-0 leading-none">
                  {isSpaceMenuOpen ? "expand_less" : "expand_more"}
                </span>
              </button>

              {isSpaceMenuOpen && (
                <DraggableSheet
                  onClose={() => setIsSpaceMenuOpen(false)}
                  backdropClassName="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px] z-[1190] sm:hidden gm-backdrop-in"
                  panelClassName="fixed inset-x-0 bottom-0 max-h-[82dvh] rounded-t-3xl pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] gm-slide-up overflow-y-auto bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl z-[1200] p-3 pt-1 space-y-2 sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-2 sm:w-80 sm:max-h-[calc(100dvh-5rem)] sm:rounded-2xl sm:border sm:p-2 sm:pb-2 sm:space-y-1.5 sm:gm-popover-in"
                >
                    <div className="px-2.5 py-1.5 rounded-xl bg-[#f8f9ff] dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60 text-[10.5px] leading-snug text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                    <span className="material-symbols-outlined text-[14px] text-orange-600 dark:text-orange-400 shrink-0 mt-0.5 leading-none">
                      info
                    </span>
                    <span>{t("spaces.switcher_info_banner")}</span>
                  </div>
                  {/* Grupos de amigos */}
                  {workspace.myGroups.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-2.5 pt-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                        <span>{t("spaces.my_groups_section")}</span>
                        <span>{workspace.myGroups.length}</span>
                      </div>
                      {workspace.myGroups.length > 3 && (
                        <div className="px-1 pb-1">
                          <input
                            type="text"
                            value={spaceSearch}
                            onChange={(e) => setSpaceSearch(e.target.value)}
                            placeholder={t("admin_groups.search_placeholder")}
                            className="w-full px-3 py-1.5 rounded-full text-xs bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-orange-500"
                          />
                        </div>
                      )}
                      <div className="max-h-52 overflow-y-auto space-y-0.5">
                        {[...workspace.myGroups]
                          .sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }))
                          .filter((g) =>
                            !spaceSearch.trim()
                              ? true
                              : g.name.toLowerCase().includes(spaceSearch.trim().toLowerCase())
                          )
                          .map((g) => {
                          const isCurrent =
                            workspace.mode === "group" && workspace.groupId === g.id;
                          return (
                            <div
                              key={g.id}
                              className={`flex items-center justify-between gap-1 rounded-xl p-1 ${
                                isCurrent
                                  ? "bg-orange-50 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60"
                                  : "hover:bg-[#f2f3ff] dark:hover:bg-slate-800/70"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSelectSpace(`group:${g.id}`)}
                                className="flex-1 flex items-center gap-2.5 px-2 py-1.5 text-left min-w-0 cursor-pointer"
                              >
                                <span className="text-base leading-none shrink-0">{g.icon}</span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                                      {g.name}
                                    </span>
                                    {(g.isOwner || g.myRole === "admin") && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[9px] font-black uppercase">
                                        {g.isOwner ? t("groups.owner_badge") : t("spaces.group_admin_badge")}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                    {g.placesCount} {t("places.locales_count")} • {g.membersCount}{" "}
                                    {t("spaces.members_short")}
                                  </div>
                                </div>
                              </button>
                              {(g.isOwner || g.myRole === "admin") && (
                                <Link
                                  href={`/group-admin?groupId=${g.id}`}
                                  onClick={() => setIsSpaceMenuOpen(false)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-orange-600 hover:bg-white dark:hover:bg-slate-900 transition shrink-0"
                                  title={t("spaces.manage_group_btn")}
                                >
                                  <span className="material-symbols-outlined text-base leading-none">
                                    settings
                                  </span>
                                </Link>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Espacio personal y Vista Todo junto */}
                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => handleSelectSpace("personal")}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                        workspace.mode === "personal"
                          ? "bg-orange-50 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60"
                          : "hover:bg-[#f2f3ff] dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-base leading-none">🏠</span>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                            {t("spaces.personal_map")}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {t("spaces.personal_subtitle")} ({workspace.personalPlacesCount})
                          </div>
                        </div>
                      </div>
                      {workspace.mode === "personal" && (
                        <span className="material-symbols-outlined text-sm text-orange-600">
                          check
                        </span>
                      )}
                    </button>

                    {(workspace.myGroups?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSelectSpace("all")}
                        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                          workspace.mode === "all"
                            ? "bg-orange-50 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60"
                            : "hover:bg-[#f2f3ff] dark:hover:bg-slate-800/70"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-base leading-none">🌍</span>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                              {t("spaces.all_my_places")}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {t("spaces.all_my_places_desc")}
                            </div>
                          </div>
                        </div>
                        {workspace.mode === "all" && (
                          <span className="material-symbols-outlined text-sm text-orange-600">
                            check
                          </span>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Acciones rápidas de grupo */}
                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    {workspace.mode === "group" && workspace.group && workspace.isSpaceAdmin && (
                      <Link
                        href={`/group-admin?groupId=${workspace.group.id}`}
                        onClick={() => setIsSpaceMenuOpen(false)}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-900/40 text-orange-700 dark:text-orange-300 text-xs font-extrabold transition"
                      >
                        <span className="material-symbols-outlined text-base leading-none">
                          tune
                        </span>
                        <span className="truncate">
                          {t("spaces.manage_active_group", { name: workspace.group.name })}
                        </span>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setIsSpaceMenuOpen(false);
                        setIsGroupsOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-[#f2f3ff] dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-base text-orange-600 leading-none">
                        group_add
                      </span>
                      <span>{t("spaces.create_or_manage_groups")}</span>
                    </button>
                  </div>
                </DraggableSheet>
              )}
            </div>
          )}
        </div>

        {/* User profile pill & controls */}
        <div className="relative z-10 flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Actividad reciente del grupo */}
          {workspace && workspace.mode !== "personal" && (
            <button
              type="button"
              onClick={() => {
                setHasUnreadActivity(false);
                if (typeof window !== "undefined") {
                  try {
                    localStorage.setItem("gastromap_activity_seen_at", new Date().toISOString());
                  } catch {
                    // Silencioso
                  }
                }
                setIsActivityOpen(true);
              }}
              className="relative w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/50 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center transition cursor-pointer active:scale-95"
              title={t("activity.title")}
              aria-label={t("activity.title")}
            >
              <span className="material-symbols-outlined text-[18px] leading-none">
                notifications_active
              </span>
              {hasUnreadActivity && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-orange-600 ring-2 ring-white dark:ring-slate-900 animate-pulse" />
              )}
            </button>
          )}

          {/* Aviso de nueva versión disponible estilo TVSpy */}
          {updateInfo?.hasUpdate && (
            <a
              href={updateInfo.releaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold hover:bg-amber-500/25 transition shadow-xs animate-pulse"
              title={t("version.update_available_title")}
            >
              <span className="material-symbols-outlined text-sm leading-none">new_releases</span>
              <span>
                {t("version.new_version_available", { version: updateInfo.latestVersion })}
              </span>
            </a>
          )}

          {/* Guía rápida, modo claro/oscuro e idioma (visibles en sm+, en móvil dentro del menú) */}
          <div className="hidden sm:flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={openQuickGuide}
              className="relative inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-orange-50 dark:hover:bg-orange-950/50 text-slate-600 dark:text-slate-300 hover:text-orange-600 dark:hover:text-orange-400 border border-slate-200/70 dark:border-slate-700 transition cursor-pointer active:scale-95"
              title={t("help.quick_guide_btn")}
              aria-label={t("help.quick_guide_btn")}
            >
              <span className="material-symbols-outlined text-[18px] leading-none">
                help_outline
              </span>
              {!hasSeenGuide && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-orange-600 ring-2 ring-white dark:ring-slate-900 animate-pulse" />
              )}
            </button>
            <ThemeToggle />
            <LanguageSelector />
          </div>

          {/* Enlace Explorar listas públicas (solo si está activado en /admin) */}
          {canUseExplore && exploreListsEnabled && (
            <Link
              href="/explore"
              className={`hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border transition shadow-xs ${
                pathname === "/explore"
                  ? "bg-orange-600 text-white border-orange-600"
                  : "bg-[#f2f3ff] dark:bg-slate-800 hover:bg-orange-50 dark:hover:bg-orange-950/40 text-slate-700 dark:text-slate-200 hover:text-orange-700 dark:hover:text-orange-300 border-slate-200/80 dark:border-slate-700"
              }`}
              title={t("explore.nav_title")}
            >
              <span className="material-symbols-outlined text-sm leading-none">
                travel_explore
              </span>
              <span>{t("explore.nav_label")}</span>
            </Link>
          )}

          {/* Botón Panel Admin */}
          {canUseAdmin && currentUser.role === "admin" && (
            <Link
              href="/admin"
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-600 hover:text-white text-orange-900 dark:text-orange-200 font-bold text-xs border border-orange-200/80 dark:border-orange-800/60 transition shadow-xs group"
              title="Ir al panel de administración"
            >
              <span className="material-symbols-outlined text-sm text-orange-600 group-hover:text-white">admin_panel_settings</span>
              <span>{t("nav.admin")}</span>
            </Link>
          )}

          {/* Menú de Usuario Unificado (Móvil y Escritorio) */}
          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              className="flex items-center gap-1.5 p-0.5 sm:p-1 sm:pr-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              aria-label="Abrir menú de usuario"
              aria-expanded={isMenuOpen}
            >
              <div className="relative">
                <div className="w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-orange-600 sm:bg-orange-100 dark:sm:bg-orange-950/80 text-white sm:text-orange-900 dark:sm:text-orange-200 font-extrabold text-xs flex items-center justify-center shadow-xs sm:border sm:border-orange-200 dark:sm:border-orange-800">
                  {displayUsername.charAt(0).toUpperCase()}
                </div>
                {currentUser.role === "admin" && (
                  <span className="absolute -bottom-1 right-0 px-1 rounded-full bg-violet-600 text-white text-[8px] leading-tight font-black uppercase tracking-wider">
                    {isLocal ? "Admin" : "Super"}
                  </span>
                )}
              </div>
              <span className="hidden sm:inline material-symbols-outlined text-sm text-slate-400">
                {isMenuOpen ? "expand_less" : "expand_more"}
              </span>
            </button>

            {/* Menú Desplegable Flotante en Portal (en móvil sale desde abajo como BottomSheet, igual que Wrapped) */}
            {isMenuOpen && typeof document !== "undefined" && createPortal(
              <DraggableSheet
                onClose={() => {
                  setIsMenuOpen(false);
                  setConfirmClearCache(false);
                }}
                backdropClassName="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px] z-[1190] sm:bg-transparent sm:backdrop-blur-none gm-backdrop-in"
                panelRef={menuPanelRef}
                panelStyle={
                  menuPos
                    ? ({
                        "--gm-menu-top": `${menuPos.top}px`,
                        "--gm-menu-right": `${menuPos.right}px`,
                      } as React.CSSProperties)
                    : undefined
                }
                panelClassName="fixed inset-x-0 bottom-0 max-h-[82dvh] rounded-t-3xl pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] gm-slide-up sm:left-auto sm:bottom-auto sm:top-[var(--gm-menu-top,3.5rem)] sm:right-[var(--gm-menu-right,1rem)] sm:w-64 sm:max-h-[calc(100dvh-5rem)] sm:rounded-2xl sm:pb-2 sm:gm-popover-in overflow-y-auto bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl z-[1200] p-2.5 pt-1 sm:p-2 space-y-1"
              >
                {/* Cabecera con datos del usuario */}
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800/80">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        @{displayUsername}
                      </span>
                      {currentUser.role === "admin" && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-violet-600 text-white uppercase tracking-wider shrink-0">
                          {isLocal ? "ADMIN" : "SUPERADMIN"}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        setConfirmClearCache(false);
                      }}
                      aria-label={t("common.close")}
                      title={t("common.close")}
                      className="sm:hidden p-1 -mr-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer inline-flex items-center justify-center shrink-0"
                    >
                      <span className="material-symbols-outlined text-[18px] leading-none">close</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {currentUser.email}
                  </p>
                </div>

                {/* Tema e idioma rápidos en móvil dentro del menú */}
                <div className="sm:hidden flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <ThemeToggle showLabels className="flex-1" />
                  <LanguageSelector />
                </div>

                {/* Opciones del menú organizadas por bloques */}
                <div className="pt-1 space-y-2 text-xs">
                  {/* Aviso de nueva versión en móvil dentro del menú */}
                  {updateInfo?.hasUpdate && (
                    <a
                      href={updateInfo.releaseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setIsMenuOpen(false)}
                      className="md:hidden w-full flex items-center gap-3 sm:gap-2 px-3 py-3 sm:py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 text-sm sm:text-xs text-amber-800 dark:text-amber-200 font-bold transition text-left"
                    >
                      <span className="material-symbols-outlined text-[22px] sm:text-base leading-none text-amber-600">
                        new_releases
                      </span>
                      <span className="truncate">
                        {t("version.new_version_available", { version: updateInfo.latestVersion })}
                      </span>
                    </a>
                  )}

                  {/* Panel Admin (accesible en móvil dentro del menú) */}
                  {canUseAdmin && currentUser.role === "admin" && (
                    <Link
                      href="/admin"
                      onClick={() => setIsMenuOpen(false)}
                      className="sm:hidden w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm text-orange-700 dark:text-orange-300 bg-orange-50/70 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-900/50 font-bold transition text-left"
                    >
                      <span className="material-symbols-outlined text-[22px] leading-none">admin_panel_settings</span>
                      <span>{t("nav.admin")}</span>
                    </Link>
                  )}

                  {/* Bloque 1: Colecciones, grupos y estadísticas */}
                  <div className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        setIsListsOpen(true);
                      }}
                      className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                    >
                      <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
                        collections_bookmark
                      </span>
                      <span>{t("lists.menu_label")}</span>
                    </button>

                    {canUseExplore && exploreListsEnabled && (
                      <Link
                        href="/explore"
                        onClick={() => setIsMenuOpen(false)}
                        className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                      >
                        <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-orange-600 dark:text-orange-400">
                          travel_explore
                        </span>
                        <span>{t("explore.menu_label")}</span>
                      </Link>
                    )}

                    {canUseGroups && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          setIsGroupsOpen(true);
                        }}
                        className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                      >
                        <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
                          group
                        </span>
                        <span>{t("nav.my_groups")}</span>
                      </button>
                    )}

                    {canUseActivityFeed && workspace && workspace.mode !== "personal" && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          setHasUnreadActivity(false);
                          if (typeof window !== "undefined") {
                            try {
                              localStorage.setItem("gastromap_activity_seen_at", new Date().toISOString());
                            } catch {
                              // Silencioso
                            }
                          }
                          setIsActivityOpen(true);
                        }}
                        className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                      >
                        <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-amber-500 group-hover:text-amber-600 transition-colors">
                          notifications_active
                        </span>
                        <span className="flex-1">{t("activity.menu_label")}</span>
                        {hasUnreadActivity && (
                          <span className="w-2 h-2 rounded-full bg-orange-600 shrink-0" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        setIsStatsOpen(true);
                      }}
                      className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                    >
                      <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
                        bar_chart
                      </span>
                      <span>{t("nav.my_stats")}</span>
                    </button>
                  </div>

                  {/* Bloque 2: Ayuda y proyecto */}
                  <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        openQuickGuide();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                    >
                      <span className="flex items-center gap-3 sm:gap-2.5 min-w-0">
                        <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-orange-600 dark:text-orange-400">
                          help_outline
                        </span>
                        <span>{t("help.quick_guide_btn")}</span>
                      </span>
                      {!hasSeenGuide && (
                        <span className="w-2 h-2 rounded-full bg-orange-600 animate-pulse shrink-0" />
                      )}
                    </button>

                    <Link
                      href="/docs"
                      onClick={() => setIsMenuOpen(false)}
                      className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                    >
                      <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
                        menu_book
                      </span>
                      <span>{t("nav.documentation")}</span>
                    </Link>

                    <a
                      href={SITE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setIsMenuOpen(false)}
                      className="hidden sm:flex w-full items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                    >
                      <span className="material-symbols-outlined text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
                        language
                      </span>
                      <span>{t("nav.official_website")}</span>
                    </a>

                    {!isNativeAndroid && !isAndroidAppWebView && (
                      <a
                        href="https://www.paypal.me/alebupal"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setIsMenuOpen(false)}
                        className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/35 font-semibold transition cursor-pointer text-left group"
                      >
                        <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-amber-500">
                          volunteer_activism
                        </span>
                        <span>{t("nav.donate_paypal")}</span>
                      </a>
                    )}
                  </div>

                  {/* Bloque 3: App Android y modo (solo cuando aplica) */}
                  {(isAndroidBrowser || isNativeAndroid || isLocal || isAndroidAppWebView) && (
                    <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
                      {isAndroidBrowser && (
                        <a
                          href="https://play.google.com/store/apps/details?id=com.alebupal.gastromap"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setIsMenuOpen(false)}
                          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-orange-700 dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950/35 font-semibold transition cursor-pointer text-left group"
                        >
                          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-orange-600">
                            android
                          </span>
                          <span>{t("nav.get_android_app")}</span>
                        </a>
                      )}

                      {isNativeAndroid &&
                        (typeof window === "undefined" ||
                          (
                            window as unknown as {
                              GASTROMAP_ANDROID_CONFIG?: { adsEnabled?: boolean };
                            }
                          ).GASTROMAP_ANDROID_CONFIG?.adsEnabled !== false) && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            setIsAdFreeModalOpen(true);
                          }}
                          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 font-semibold transition cursor-pointer text-left group"
                        >
                          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-amber-500">
                            workspace_premium
                          </span>
                          <span>{t("monetization.title")}</span>
                        </button>
                      )}

                      {(isNativeAndroid || isLocal || isAndroidAppWebView) && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            if (isLocal) {
                              window.dispatchEvent(new Event("gastromap:request-switch-mode"));
                            } else {
                              window.location.href = "https://localhost/?switchMode=1";
                            }
                          }}
                          className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                        >
                          <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-orange-600">
                            swap_horiz
                          </span>
                          <span>{t("android_mode.switch_mode_btn")}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Bloque 4: Cuenta y sistema */}
                  <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        setIsEditProfileOpen(true);
                      }}
                      className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                    >
                      <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors">
                        manage_accounts
                      </span>
                      <span>{t("nav.profile")}</span>
                    </button>

                    {isLocal && (
                      <Link
                        href="/admin"
                        onClick={() => setIsMenuOpen(false)}
                        className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-left group"
                      >
                        <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none text-orange-600">
                          tune
                        </span>
                        <span>{t("nav.local_settings")}</span>
                      </Link>
                    )}

                    <button
                      type="button"
                      disabled={clearingCache}
                      onClick={async () => {
                        if (!confirmClearCache) {
                          setConfirmClearCache(true);
                          return;
                        }
                        setClearingCache(true);
                        await clearAppOfflineCache();
                        setConfirmClearCache(false);
                        setIsMenuOpen(false);
                        setClearingCache(false);
                        window.location.replace(window.location.pathname + window.location.search);
                      }}
                      className={`w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-sm sm:text-xs font-semibold transition cursor-pointer text-left group disabled:opacity-50 ${
                        confirmClearCache
                          ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60"
                          : "text-slate-700 dark:text-slate-300 hover:bg-[#f2f3ff] dark:hover:bg-slate-800"
                      }`}
                    >
                      <span className={`material-symbols-outlined text-[22px] sm:text-[18px] leading-none ${confirmClearCache ? "text-amber-600 dark:text-amber-400" : "text-slate-500 dark:text-slate-400 group-hover:text-orange-600 transition-colors"}`}>
                        cleaning_services
                      </span>
                      <span>
                        {clearingCache
                          ? t("nav.clearing_cache")
                          : confirmClearCache
                            ? t("nav.clear_cache_tap_confirm")
                            : t("nav.clear_cache")}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Divisor y botón de cerrar sesión (solo en modo servidor) */}
                {!isLocal && (
                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                    <form action={logoutAction}>
                      <button
                        type="submit"
                        className="w-full flex items-center gap-3 sm:gap-2.5 px-3 py-3 sm:py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold transition cursor-pointer text-left text-sm sm:text-xs"
                      >
                        <span className="material-symbols-outlined text-[22px] sm:text-[18px] leading-none">
                          logout
                        </span>
                        <span>{t("nav.logout")}</span>
                      </button>
                    </form>
                  </div>
                )}
              </DraggableSheet>,
              document.body
            )}
          </div>
        </div>
      </header>

      {/* Modales cargados bajo demanda (code-splitting) solo cuando se abren */}
      {isEditProfileOpen && (
        <EditProfileModal
          isOpen={isEditProfileOpen}
          onClose={() => setIsEditProfileOpen(false)}
          currentUser={currentUser}
        />
      )}

      {isListsOpen && (
        <ListsModal
          isOpen={isListsOpen}
          onClose={() => setIsListsOpen(false)}
        />
      )}

      {canUseGroups && isGroupsOpen && (
        <GroupsModal
          isOpen={isGroupsOpen}
          onClose={() => setIsGroupsOpen(false)}
          currentUserId={currentUser.id}
        />
      )}

      {isStatsOpen && (
        <StatsModal
          isOpen={isStatsOpen}
          onClose={() => setIsStatsOpen(false)}
          username={displayUsername}
        />
      )}

      {isQuickGuideOpen && (
        <QuickGuideModal
          isOpen={isQuickGuideOpen}
          onClose={() => setIsQuickGuideOpen(false)}
        />
      )}

      {isAdFreeModalOpen && (
        <AdFreeSubscriptionModal
          isOpen={isAdFreeModalOpen}
          onClose={() => setIsAdFreeModalOpen(false)}
          isAdFree={isAdFree}
          onLoadPlanPrices={async () => {
            const bridge = (
              window as unknown as {
                GastroMapMonetization?: {
                  getPlanPrices?: () => Promise<Partial<Record<"monthly" | "yearly" | "lifetime", string>>>;
                };
              }
            ).GastroMapMonetization;
            if (!bridge?.getPlanPrices) return {};
            return await bridge.getPlanPrices();
          }}
          onPurchasePlan={async (planId) => {
            const bridge = (
              window as unknown as {
                GastroMapMonetization?: {
                  purchasePlan?: (
                    id: string
                  ) => Promise<{ ok: boolean; reason?: string; message?: string }>;
                };
              }
            ).GastroMapMonetization;
            if (!bridge?.purchasePlan) {
              return { ok: false, reason: "play_store_only" };
            }
            const res = await bridge.purchasePlan(planId);
            if (res.ok) setIsAdFree(true);
            return res;
          }}
          onRestorePurchases={async () => {
            const bridge = (
              window as unknown as {
                GastroMapMonetization?: {
                  restorePurchases?: () => Promise<{ restored: boolean }>;
                };
              }
            ).GastroMapMonetization;
            if (!bridge?.restorePurchases) return false;
            const res = await bridge.restorePurchases();
            if (res.restored) setIsAdFree(true);
            return Boolean(res.restored);
          }}
        />
      )}

      {canUseActivityFeed && isActivityOpen && (
        <GroupActivityModal
          isOpen={isActivityOpen}
          onClose={() => setIsActivityOpen(false)}
          onFocusPlace={(placeId) => {
            if (typeof window !== "undefined" && window.location.pathname === "/") {
              window.dispatchEvent(
                new CustomEvent("gastromap:focus-place", { detail: { placeId } })
              );
            } else {
              router.push(`/?focus=${encodeURIComponent(placeId)}`);
            }
          }}
          onOpenPoll={(pollId) => {
            if (typeof window !== "undefined" && window.location.pathname === "/") {
              window.dispatchEvent(
                new CustomEvent("gastromap:open-poll", { detail: { pollId } })
              );
            } else {
              router.push(`/?poll=${encodeURIComponent(pollId)}`);
            }
          }}
        />
      )}
    </>
  );
}
