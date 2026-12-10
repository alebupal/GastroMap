import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getActiveWorkspace } from "@/lib/workspace";
import { isExploreListsEnabled } from "@/lib/actions/settings";
import { getPublicExploreListsAction } from "@/lib/actions/explore";
import { UserHeader } from "@/components/profile/UserHeader";
import { ExploreListsClient } from "@/components/explore/ExploreListsClient";
import type { CopyTargetSpaceOption } from "@/components/places/CopyPlaceModal";
import { GastroMapIcon } from "@/components/ui/GastroMapLogo";
import { APP_VERSION } from "@/lib/version";
import { getT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Explorar listas públicas | GastroMap",
  description: "Descubre rutas y guías gastronómicas públicas votadas por la comunidad",
};

export default async function ExplorePage() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect("/login?callbackUrl=/explore");
  }

  const [workspace, exploreEnabled, exploreRes, t] = await Promise.all([
    getActiveWorkspace(),
    isExploreListsEnabled(),
    getPublicExploreListsAction({ sort: "trending", range: "all" }),
    getT(),
  ]);

  const availableSpaces: CopyTargetSpaceOption[] = [
    ...(workspace?.myGroups || []).map((g) => ({
      id: g.id,
      name: g.name,
      icon: g.icon || "🍻",
    })),
    {
      id: "personal",
      name: t("spaces.personal_map"),
      icon: "🏠",
      isPersonal: true,
    },
  ];

  return (
    <div className="min-h-screen bg-[#faf8ff] dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors duration-200">
      <div className="max-w-[1720px] mx-auto w-full px-3 sm:px-6 lg:px-8 py-3 flex-1 flex flex-col gap-4">
        <UserHeader
          currentUser={currentUser}
          workspace={workspace}
          exploreListsEnabled={exploreEnabled}
        />

        {!exploreEnabled ? (
          <div className="max-w-xl mx-auto w-full my-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-8 text-center shadow-xs space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
              <span className="material-symbols-outlined text-3xl">visibility_off</span>
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {t("explore.disabled_title")}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {t("explore.disabled_desc")}
            </p>
            <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition"
              >
                <span className="material-symbols-outlined text-base leading-none">arrow_back</span>
                <span>{t("explore.back_to_catalog")}</span>
              </Link>
              {currentUser.role === "admin" && (
                <Link
                  href="/admin?tab=system"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition"
                >
                  <span className="material-symbols-outlined text-base leading-none">tune</span>
                  <span>{t("explore.enable_in_admin")}</span>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <ExploreListsClient
            initialLists={exploreRes.lists}
            availableSpaces={availableSpaces}
            activeGroupId={workspace?.mode === "group" ? workspace.group?.id ?? null : null}
          />
        )}
      </div>

      <footer className="w-full bg-[#f2f3ff] dark:bg-slate-900/60 border-t border-slate-200/60 dark:border-slate-800/60 py-5 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:py-6 lg:pb-6 mt-6">
        <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <GastroMapIcon className="w-6 h-6 shrink-0 shadow-xs rounded-[28%]" />
            <span className="font-bold text-slate-900 dark:text-slate-100">
              Gastro<span className="text-[#ea580c]">Map</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              v{APP_VERSION}
            </span>
          </div>

          <div className="flex items-center gap-4 font-semibold flex-wrap justify-center">
            <a
              href={
                process.env.LANDING_URL ||
                process.env.NEXT_PUBLIC_LANDING_URL ||
                "https://gastromap.duckdns.org/"
              }
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-orange-600 transition"
            >
              {t("nav.official_website")}
            </a>
            <Link href="/docs" className="hover:text-orange-600 transition">
              {t("nav.documentation")}
            </Link>
            <a
              href="https://github.com/alebupal/GastroMap"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-orange-600 transition"
            >
              GitHub
            </a>
            <a
              href="https://www.paypal.me/alebupal"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 hover:bg-rose-100 font-bold transition shadow-xs"
            >
              <span className="material-symbols-outlined text-sm leading-none">favorite</span>
              <span>{t("nav.donate")}</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
