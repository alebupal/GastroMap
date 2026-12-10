"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  getPublicExploreListsAction,
  togglePublicListUpvoteAction,
} from "@/lib/actions/explore";
import { importPublicGuideToSpaceAction } from "@/lib/actions/lists";
import type {
  ExplorePublicListEntry,
  ExploreSortMode,
  ExploreTimeRange,
} from "@/lib/explore-lists";
import type { CopyTargetSpaceOption } from "@/components/places/CopyPlaceModal";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";

interface ExploreListsClientProps {
  initialLists: ExplorePublicListEntry[];
  availableSpaces: CopyTargetSpaceOption[];
  activeGroupId: string | null;
}

const SORT_OPTIONS: Array<{ id: ExploreSortMode; icon: string; key: string }> = [
  { id: "trending", icon: "local_fire_department", key: "explore.sort_trending" },
  { id: "recent", icon: "schedule", key: "explore.sort_recent" },
  { id: "top", icon: "workspace_premium", key: "explore.sort_top" },
];

const TIME_OPTIONS: Array<{ id: ExploreTimeRange; key: string }> = [
  { id: "day", key: "explore.range_day" },
  { id: "week", key: "explore.range_week" },
  { id: "month", key: "explore.range_month" },
  { id: "year", key: "explore.range_year" },
  { id: "all", key: "explore.range_all" },
];

export function ExploreListsClient({
  initialLists,
  availableSpaces,
  activeGroupId,
}: ExploreListsClientProps) {
  const { t, locale } = useT();
  const { toast } = useToast();

  const [lists, setLists] = useState<ExplorePublicListEntry[]>(initialLists);
  const [sort, setSort] = useState<ExploreSortMode>("trending");
  const [range, setRange] = useState<ExploreTimeRange>("all");
  const [query, setQuery] = useState("");
  const [onlyItinerary, setOnlyItinerary] = useState(false);
  const [isRefreshing, startRefresh] = useTransition();

  const [votingIds, setVotingIds] = useState<Record<string, boolean>>({});
  const [importTargetList, setImportTargetList] =
    useState<ExplorePublicListEntry | null>(null);
  const [importingSpaceKey, setImportingSpaceKey] = useState<string | null>(null);

  function refreshLists(next: {
    sort?: ExploreSortMode;
    range?: ExploreTimeRange;
    query?: string;
    onlyItinerary?: boolean;
  }) {
    const nextSort = next.sort ?? sort;
    const nextRange = next.range ?? range;
    const nextQuery = next.query !== undefined ? next.query : query;
    const nextOnlyItinerary =
      next.onlyItinerary !== undefined ? next.onlyItinerary : onlyItinerary;

    startRefresh(async () => {
      const res = await getPublicExploreListsAction({
        sort: nextSort,
        range: nextRange,
        query: nextQuery,
        onlyItinerary: nextOnlyItinerary,
      });
      if (!res.error) {
        setLists(res.lists);
      }
    });
  }

  async function handleToggleUpvote(item: ExplorePublicListEntry) {
    if (votingIds[item.id]) return;

    const prevVoted = item.userHasVoted;
    const prevUpvotes = item.upvotesCount;
    const prevInRange = item.votesInRange;
    const delta = prevVoted ? -1 : 1;

    setVotingIds((prev) => ({ ...prev, [item.id]: true }));
    setLists((prev) =>
      prev.map((entry) =>
        entry.id === item.id
          ? {
              ...entry,
              userHasVoted: !prevVoted,
              upvotesCount: Math.max(0, prevUpvotes + delta),
              votesInRange: Math.max(0, prevInRange + delta),
            }
          : entry
      )
    );

    const res = await togglePublicListUpvoteAction(item.id);
    setVotingIds((prev) => ({ ...prev, [item.id]: false }));

    if (res.error) {
      setLists((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                userHasVoted: prevVoted,
                upvotesCount: prevUpvotes,
                votesInRange: prevInRange,
              }
            : entry
        )
      );
      toast(res.error, { kind: "error" });
      return;
    }

    if (typeof res.upvotesCount === "number" && typeof res.voted === "boolean") {
      setLists((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                userHasVoted: res.voted!,
                upvotesCount: res.upvotesCount!,
              }
            : entry
        )
      );
    }
  }

  async function handleConfirmImport(
    listEntry: ExplorePublicListEntry,
    spaceOptionId: string
  ) {
    if (importingSpaceKey !== null) return;
    setImportingSpaceKey(spaceOptionId);
    const targetGroupId = spaceOptionId === "personal" ? null : spaceOptionId;

    const res = await importPublicGuideToSpaceAction(listEntry.shareSlug, targetGroupId, {
      createListCopy: true,
    });
    setImportingSpaceKey(null);

    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }

    setImportTargetList(null);
    if (res.createdListName) {
      toast(
        t("explore.import_success_with_list", {
          list: res.createdListName,
          imported: String(res.importedCount ?? 0),
          skipped: String(res.skippedCount ?? 0),
        }),
        { kind: "success" }
      );
    } else if ((res.importedCount ?? 0) === 0) {
      toast(t("lists.save_guide_all_skipped_toast"), { kind: "info" });
    } else {
      toast(
        t("lists.save_guide_imported_toast", {
          imported: String(res.importedCount ?? 0),
          skipped: String(res.skippedCount ?? 0),
        }),
        { kind: "success" }
      );
    }
  }

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(locale === "en" ? "en-GB" : "es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="space-y-5">
      {/* Cabecera de sección */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <span className="material-symbols-outlined text-2xl">travel_explore</span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {t("explore.title")}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-xs font-extrabold">
                  {t("explore.results_count", { count: lists.length })}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
                {t("explore.subtitle")}
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition self-start lg:self-auto"
          >
            <span className="material-symbols-outlined text-base leading-none">arrow_back</span>
            <span>{t("explore.back_to_catalog")}</span>
          </Link>
        </div>

        {/* Barra de ordenación (En tendencia / Recientes / Top) + filtro temporal + buscador */}
        <div className="flex flex-col gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Tabs de criterio */}
            <div
              role="tablist"
              aria-label={t("explore.sort_aria")}
              className="inline-flex items-center p-1 rounded-full bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 self-start overflow-x-auto max-w-full"
            >
              {SORT_OPTIONS.map((opt) => {
                const active = sort === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSort(opt.id);
                      refreshLists({ sort: opt.id });
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      active
                        ? "bg-orange-600 text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <span className="material-symbols-outlined text-sm leading-none">
                      {opt.icon}
                    </span>
                    <span>{t(opt.key)}</span>
                  </button>
                );
              })}
            </div>

            {/* Rango temporal */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mr-1">
                {t("explore.range_label")}:
              </span>
              {TIME_OPTIONS.map((opt) => {
                const active = range === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setRange(opt.id);
                      refreshLists({ range: opt.id });
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                      active
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs"
                        : "bg-[#f8f9ff] dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 hover:border-orange-300"
                    }`}
                  >
                    {t(opt.key)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Buscador + filtro itinerarios */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <span className="material-symbols-outlined text-lg text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                search
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery(val);
                  refreshLists({ query: val });
                }}
                placeholder={t("explore.search_placeholder")}
                className="w-full pl-10 pr-4 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#f8f9ff] dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                const nextVal = !onlyItinerary;
                setOnlyItinerary(nextVal);
                refreshLists({ onlyItinerary: nextVal });
              }}
              aria-pressed={onlyItinerary}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold border transition cursor-pointer shrink-0 ${
                onlyItinerary
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                  : "bg-[#f8f9ff] dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
              }`}
            >
              <span className="material-symbols-outlined text-base leading-none">route</span>
              <span>{t("explore.only_itineraries")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Estado vacío o grid de listas */}
      {isRefreshing && lists.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
          {t("common.loading")}
        </div>
      ) : lists.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-10 text-center space-y-3">
          <span className="material-symbols-outlined text-4xl text-slate-300 dark:text-slate-600">
            travel_explore
          </span>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            {t("explore.empty_title")}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {t("explore.empty_desc")}
          </p>
          {(query || onlyItinerary || range !== "all") && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setOnlyItinerary(false);
                setRange("all");
                refreshLists({ query: "", onlyItinerary: false, range: "all" });
              }}
              className="px-4 py-2 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition cursor-pointer"
            >
              {t("explore.clear_filters")}
            </button>
          )}
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 transition-opacity ${
            isRefreshing ? "opacity-65" : "opacity-100"
          }`}
        >
          {lists.map((item) => {
            const authorHandle = item.authorUsername
              ? `@${item.authorUsername}`
              : item.authorName;
            return (
              <article
                key={item.id}
                className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-xs hover:shadow-md hover:border-orange-300/80 dark:hover:border-orange-700/70 transition flex flex-col gap-3.5"
              >
                {/* Fila superior: Icono + Título + Botón Upvote */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/70 dark:border-orange-800/60 flex items-center justify-center text-xl shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/guide/${item.shareSlug}`}
                        className="font-extrabold text-base text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 transition line-clamp-2"
                      >
                        {item.name}
                      </Link>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold">{authorHandle}</span>
                        {item.groupName && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5 truncate max-w-[140px]">
                              <span>{item.groupIcon || "🍻"}</span>
                              <span className="truncate">{item.groupName}</span>
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span>{formatDate(item.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Botón tipo Up (Upvote / Like) */}
                  <button
                    type="button"
                    disabled={Boolean(votingIds[item.id])}
                    onClick={() => handleToggleUpvote(item)}
                    aria-pressed={item.userHasVoted}
                    aria-label={t("explore.upvote_aria", { name: item.name })}
                    title={
                      item.userHasVoted
                        ? t("explore.upvote_remove")
                        : t("explore.upvote_add")
                    }
                    className={`min-w-[54px] px-2.5 py-1.5 rounded-2xl border flex flex-col items-center justify-center leading-none transition cursor-pointer shrink-0 active:scale-95 ${
                      item.userHasVoted
                        ? "bg-orange-600 text-white border-orange-600 shadow-xs"
                        : "bg-[#f8f9ff] dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-400"
                    }`}
                  >
                    <span className="material-symbols-outlined text-lg leading-none -mb-0.5">
                      arrow_drop_up
                    </span>
                    <span className="text-xs font-extrabold">{item.upvotesCount}</span>
                  </button>
                </div>

                {/* Descripción */}
                {item.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>
                )}

                {/* Badges de paradas, días y ciudades */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 font-bold">
                    <span className="material-symbols-outlined text-xs leading-none">place</span>
                    <span>{t("lists.places_count", { count: item.stopsCount })}</span>
                  </span>
                  {item.hasItinerary && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold">
                      <span className="material-symbols-outlined text-xs leading-none">
                        calendar_today
                      </span>
                      <span>{t("explore.days_count", { count: item.daysCount })}</span>
                    </span>
                  )}
                  {item.cities.slice(0, 2).map((city) => (
                    <span
                      key={city}
                      className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium truncate max-w-[140px]"
                    >
                      {city}
                    </span>
                  ))}
                </div>

                {/* Muestra rápida de locales */}
                {item.previewNames.length > 0 && (
                  <div className="px-3 py-2 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    <span className="font-bold text-slate-500 dark:text-slate-400 mr-1">
                      {t("explore.includes_prefix")}:
                    </span>
                    {item.previewNames.join(" · ")}
                    {item.stopsCount > item.previewNames.length ? "…" : ""}
                  </div>
                )}

                {/* Botones de acción abajo */}
                <div className="mt-auto pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <Link
                    href={`/guide/${item.shareSlug}`}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#f2f3ff] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">
                      open_in_new
                    </span>
                    <span>{t("explore.view_guide")}</span>
                  </Link>

                  <button
                    type="button"
                    disabled={item.stopsCount === 0}
                    onClick={() => setImportTargetList(item)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">
                      bookmark_add
                    </span>
                    <span>{t("explore.import_to_group")}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal elegir espacio / grupo destino para importar la lista */}
      {importTargetList && (
        <div
          className="fixed inset-0 z-[1300] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => importingSpaceKey === null && setImportTargetList(null)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{importTargetList.icon}</span>
                  <span>{t("explore.import_modal_title")}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {t("explore.import_modal_desc", { name: importTargetList.name })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportTargetList(null)}
                disabled={importingSpaceKey !== null}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={t("common.close")}
              >
                <span className="material-symbols-outlined text-lg leading-none">close</span>
              </button>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
              {availableSpaces.map((sp) => {
                const isActiveWorkspace =
                  (!sp.isPersonal && sp.id === activeGroupId) ||
                  (Boolean(sp.isPersonal) && activeGroupId === null);
                const isBusy = importingSpaceKey === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    disabled={importingSpaceKey !== null}
                    onClick={() => handleConfirmImport(importTargetList, sp.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border text-left transition cursor-pointer disabled:opacity-60 ${
                      isActiveWorkspace
                        ? "bg-orange-50/80 dark:bg-orange-950/35 border-orange-300 dark:border-orange-800/60"
                        : "bg-[#f8f9ff] dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700 hover:border-orange-300"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-lg shrink-0">{sp.icon || "🍻"}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {sp.name}
                        </p>
                        {isActiveWorkspace && (
                          <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400">
                            {t("explore.active_space_badge")}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-orange-600 dark:text-orange-400 shrink-0">
                      {isBusy ? t("explore.importing") : t("explore.import_confirm_btn")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
