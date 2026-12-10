"use client";

import { useState, useMemo } from "react";
import {
  togglePlaceClosedAction,
  type DismissedPlaceMatch,
  type PlaceWithDetails,
} from "@/lib/actions/places";
import { isValidGoogleMapsUrl } from "@/lib/maps";
import {
  buildDismissalPairKey,
  canonicalPairIds,
  findDuplicateGroupsInSpace,
  findSameNameCandidatesInSpace,
  type DuplicateMatchEntry,
} from "@/lib/place-identity";
import { EditPlaceModal } from "@/components/places/EditPlaceModal";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";

type IssueFilter =
  | "all"
  | "duplicates"
  | "same_name"
  | "invalid_url"
  | "missing_coords"
  | "no_occasion"
  | "no_city"
  | "closed";

interface DataHealthPanelProps {
  places: PlaceWithDetails[];
  occasionsList?: Array<{ id: string; name: string; icon: string }>;
  dismissedMatches?: DismissedPlaceMatch[];
  onDismissMatches?: (pairs: DismissedPlaceMatch[]) => Promise<void>;
  onRestoreMatch?: (match: DismissedPlaceMatch) => Promise<void>;
  onRequestMerge?: (
    duplicatePlace: PlaceWithDetails,
    suggestedPrimaryId?: string,
    defaultMode?: "group" | "merge",
    suggestedRelatedIds?: string[]
  ) => void;
}

export function DataHealthPanel({
  places,
  occasionsList = [],
  dismissedMatches = [],
  onDismissMatches,
  onRestoreMatch,
  onRequestMerge,
}: DataHealthPanelProps) {
  const { t, locale } = useT();
  const { toast } = useToast();
  const [filter, setFilter] = useState<IssueFilter>("all");
  const [editingPlace, setEditingPlace] = useState<PlaceWithDetails | null>(null);
  const [reopenedIds, setReopenedIds] = useState<Set<string>>(new Set());
  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const [dismissingId, setDismissingId] = useState<string | null>(null);
  const [restoringKey, setRestoringKey] = useState<string | null>(null);
  const [showDismissedList, setShowDismissedList] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const formatShortDate = (value: Date | string) =>
    new Date(value).toLocaleDateString(locale === "en" ? "en-GB" : "es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const placeById = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const dismissedKeySet = useMemo(
    () =>
      new Set(
        dismissedMatches.map((m) => buildDismissalPairKey(m.placeAId, m.placeBId, m.kind))
      ),
    [dismissedMatches]
  );

  const dismissedVisible = useMemo(() => {
    const items: Array<{
      key: string;
      raw: DismissedPlaceMatch;
      placeA: PlaceWithDetails;
      placeB: PlaceWithDetails;
    }> = [];
    for (const match of dismissedMatches) {
      const placeA = placeById.get(match.placeAId);
      const placeB = placeById.get(match.placeBId);
      if (!placeA || !placeB) continue;
      items.push({
        key: buildDismissalPairKey(match.placeAId, match.placeBId, match.kind),
        raw: match,
        placeA,
        placeB,
      });
    }
    return items;
  }, [dismissedMatches, placeById]);

  const duplicateMap = useMemo(
    () => findDuplicateGroupsInSpace(places, dismissedKeySet),
    [places, dismissedKeySet]
  );
  const sameNameMap = useMemo(
    () => findSameNameCandidatesInSpace(places, dismissedKeySet),
    [places, dismissedKeySet]
  );

  const issues = useMemo(() => {
    const list: Array<{
      place: PlaceWithDetails;
      hasDuplicates: boolean;
      duplicateMatches: DuplicateMatchEntry<PlaceWithDetails>[];
      isDuplicateOriginal: boolean;
      oldestDuplicateClusterId: string;
      hasSameName: boolean;
      sameNameMatches: DuplicateMatchEntry<PlaceWithDetails>[];
      isSameNameOriginal: boolean;
      oldestSameNameClusterId: string;
      invalidUrl: boolean;
      missingCoords: boolean;
      noOccasion: boolean;
      noCity: boolean;
      isClosed: boolean;
    }> = [];

    const sortOldestFirst = (a: PlaceWithDetails, b: PlaceWithDetails) => {
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    };

    for (const p of places) {
      const rawMatches = duplicateMap.get(p.id) || [];
      const duplicateMatches = [...rawMatches].sort((a, b) => sortOldestFirst(a.place, b.place));
      const hasDuplicates = duplicateMatches.length > 0;
      const oldestInCluster = hasDuplicates
        ? [p, ...duplicateMatches.map((m) => m.place)].sort(sortOldestFirst)[0]
        : p;
      const isDuplicateOriginal = !hasDuplicates || oldestInCluster.id === p.id;

      const rawSameName = sameNameMap.get(p.id) || [];
      const sameNameMatches = [...rawSameName].sort((a, b) => sortOldestFirst(a.place, b.place));
      const hasSameName = sameNameMatches.length > 0;
      const oldestSameName = hasSameName
        ? [p, ...sameNameMatches.map((m) => m.place)].sort(sortOldestFirst)[0]
        : p;
      const isSameNameOriginal = !hasSameName || oldestSameName.id === p.id;

      const invalidUrl = Boolean(p.googleMapsUrl && !isValidGoogleMapsUrl(p.googleMapsUrl));
      const missingCoords = p.latitude == null || p.longitude == null;
      const noOccasion = !p.occasions || p.occasions.length === 0;
      const noCity = !p.city || !p.city.trim();
      const isClosed = Boolean(p.isClosed) && !reopenedIds.has(p.id);
      if (hasDuplicates || hasSameName || invalidUrl || missingCoords || noOccasion || noCity || isClosed) {
        list.push({
          place: p,
          hasDuplicates,
          duplicateMatches,
          isDuplicateOriginal,
          oldestDuplicateClusterId: oldestInCluster.id,
          hasSameName,
          sameNameMatches,
          isSameNameOriginal,
          oldestSameNameClusterId: oldestSameName.id,
          invalidUrl,
          missingCoords,
          noOccasion,
          noCity,
          isClosed,
        });
      }
    }
    return list;
  }, [places, duplicateMap, sameNameMap, reopenedIds]);

  const counts = useMemo(
    () => ({
      all: issues.length,
      duplicates: issues.filter((i) => i.hasDuplicates).length,
      same_name: issues.filter((i) => i.hasSameName).length,
      invalid_url: issues.filter((i) => i.invalidUrl).length,
      missing_coords: issues.filter((i) => i.missingCoords).length,
      no_occasion: issues.filter((i) => i.noOccasion).length,
      no_city: issues.filter((i) => i.noCity).length,
      closed: issues.filter((i) => i.isClosed).length,
    }),
    [issues]
  );

  const visibleIssues = useMemo(() => {
    if (filter === "all") return issues;
    return issues.filter((i) => {
      if (filter === "duplicates") return i.hasDuplicates;
      if (filter === "same_name") return i.hasSameName;
      if (filter === "invalid_url") return i.invalidUrl;
      if (filter === "missing_coords") return i.missingCoords;
      if (filter === "no_occasion") return i.noOccasion;
      if (filter === "no_city") return i.noCity;
      if (filter === "closed") return i.isClosed;
      return true;
    });
  }, [issues, filter]);

  const totalPages = Math.max(1, Math.ceil(visibleIssues.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedIssues = visibleIssues.slice((safePage - 1) * pageSize, safePage * pageSize);

  async function handleReopenPlace(placeId: string) {
    setReopeningId(placeId);
    const res = await togglePlaceClosedAction(placeId, false);
    setReopeningId(null);
    if (res?.error) {
      toast(res.error, { kind: "error" });
    } else {
      setReopenedIds((prev) => new Set(prev).add(placeId));
      toast(t("cards.marked_open_toast"), { kind: "success" });
    }
  }

  async function handleDismissRowMatches(
    placeId: string,
    sameNameMatches: DuplicateMatchEntry<PlaceWithDetails>[],
    duplicateMatches: DuplicateMatchEntry<PlaceWithDetails>[]
  ) {
    if (!onDismissMatches) return;
    const pairsMap = new Map<string, DismissedPlaceMatch>();
    const includeSameName = filter === "same_name" || filter !== "duplicates";
    const includeDuplicate = filter === "duplicates" || filter !== "same_name";

    if (includeSameName) {
      for (const m of sameNameMatches) {
        const [a, b] = canonicalPairIds(placeId, m.place.id);
        pairsMap.set(buildDismissalPairKey(a, b, "same_name"), {
          placeAId: a,
          placeBId: b,
          kind: "same_name",
        });
      }
    }
    if (includeDuplicate) {
      for (const m of duplicateMatches) {
        const [a, b] = canonicalPairIds(placeId, m.place.id);
        pairsMap.set(buildDismissalPairKey(a, b, "duplicate"), {
          placeAId: a,
          placeBId: b,
          kind: "duplicate",
        });
      }
    }

    const pairs = Array.from(pairsMap.values());
    if (pairs.length === 0) return;

    setDismissingId(placeId);
    try {
      await onDismissMatches(pairs);
    } finally {
      setDismissingId(null);
    }
  }

  async function handleRestoreDismissed(item: { key: string; raw: DismissedPlaceMatch }) {
    if (!onRestoreMatch) return;
    setRestoringKey(item.key);
    try {
      await onRestoreMatch(item.raw);
    } finally {
      setRestoringKey(null);
    }
  }

  const availableTags = useMemo(
    () => Array.from(new Set(places.flatMap((p) => p.tags || []))),
    [places]
  );

  return (
    <div className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-xs space-y-4 text-left">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-900/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl leading-none">health_and_safety</span>
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              {t("data_health.title")} ({issues.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("data_health.subtitle")}
            </p>
          </div>
        </div>
        {dismissedVisible.length > 0 && (
          <button
            type="button"
            onClick={() => setShowDismissedList((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border border-slate-300 dark:border-slate-700 bg-[#f8f9ff] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm leading-none">visibility_off</span>
            <span>
              {t("data_health.dismissed_toggle", { count: dismissedVisible.length })}
            </span>
          </button>
        )}
      </div>

      {showDismissedList && dismissedVisible.length > 0 && (
        <div className="p-3 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 bg-[#f8f9ff] dark:bg-slate-800/50 space-y-2">
          <p className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            {t("data_health.dismissed_section_title")} ({dismissedVisible.length})
          </p>
          <div className="space-y-1.5">
            {dismissedVisible.map((item) => (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-700/60 text-xs"
              >
                <div className="min-w-0 flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {item.placeA.name} ↔ {item.placeB.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      item.raw.kind === "same_name"
                        ? "bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-200"
                        : "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200"
                    }`}
                  >
                    {item.raw.kind === "same_name"
                      ? `🏪 ${t("data_health.issue_same_name")}`
                      : `🔀 ${t("data_health.issue_duplicates")}`}
                  </span>
                </div>
                {onRestoreMatch && (
                  <button
                    type="button"
                    disabled={restoringKey === item.key}
                    onClick={() => handleRestoreDismissed(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-xs leading-none">undo</span>
                    <span>{t("data_health.restore_match_btn")}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filtros por tipo de incidencia */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: "all", label: `${t("places.all")} (${counts.all})` },
            { id: "duplicates", label: `🔀 ${t("data_health.issue_duplicates")} (${counts.duplicates})` },
            { id: "same_name", label: `🏪 ${t("data_health.issue_same_name")} (${counts.same_name})` },
            { id: "invalid_url", label: `${t("data_health.issue_invalid_url")} (${counts.invalid_url})` },
            { id: "missing_coords", label: `${t("data_health.issue_missing_coords")} (${counts.missing_coords})` },
            { id: "no_occasion", label: `${t("data_health.issue_no_occasion")} (${counts.no_occasion})` },
            { id: "no_city", label: `${t("data_health.issue_no_city")} (${counts.no_city})` },
            { id: "closed", label: `⚠️ ${t("data_health.issue_closed")} (${counts.closed})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setFilter(item.id);
              setPage(1);
            }}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
              filter === item.id
                ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {visibleIssues.length === 0 ? (
        <div className="p-6 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 text-center text-xs font-bold text-emerald-700 dark:text-emerald-300">
          ✓ {t("data_health.all_clean")}
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {paginatedIssues.map(
            ({
              place,
              hasDuplicates,
              duplicateMatches,
              isDuplicateOriginal,
              oldestDuplicateClusterId,
              hasSameName,
              sameNameMatches,
              isSameNameOriginal,
              oldestSameNameClusterId,
              invalidUrl,
              missingCoords,
              noOccasion,
              noCity,
              isClosed,
            }) => {
              const authorLabel = place.createdByUsername
                ? `@${place.createdByUsername}`
                : place.createdByName;
              return (
            <div
              key={place.id}
              className="p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#f8f9ff] dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                    {place.name}
                  </span>
                  {place.groupName && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-800/60">
                      {place.groupIcon || "🍻"} {place.groupName}
                    </span>
                  )}
                  {hasDuplicates && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isDuplicateOriginal
                          ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200"
                          : "bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-200"
                      }`}
                    >
                      {isDuplicateOriginal
                        ? `✓ ${t("data_health.duplicate_role_original")}`
                        : `⚠️ ${t("data_health.duplicate_role_newer")}`}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {(place.city || place.address) && (
                    <span>
                      📍 {[place.city, place.address].filter(Boolean).join(" • ")}
                    </span>
                  )}
                  <span>
                    • {authorLabel} • {formatShortDate(place.createdAt)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {hasDuplicates && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200">
                      🔀 {t("data_health.issue_duplicates")}
                    </span>
                  )}
                  {hasSameName && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-200">
                      🏪 {t("data_health.issue_same_name")}
                      {isSameNameOriginal ? ` (${t("data_health.duplicate_role_original")})` : ""}
                    </span>
                  )}
                  {isClosed && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300">
                      ⚠️ {t("data_health.issue_closed")}
                    </span>
                  )}
                  {invalidUrl && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200">
                      {t("data_health.issue_invalid_url")}
                    </span>
                  )}
                  {missingCoords && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                      {t("data_health.issue_missing_coords")}
                    </span>
                  )}
                  {noOccasion && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                      {t("data_health.issue_no_occasion")}
                    </span>
                  )}
                  {noCity && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                      {t("data_health.issue_no_city")}
                    </span>
                  )}
                </div>
                {hasDuplicates && duplicateMatches.length > 0 && (
                  <div className="space-y-1 pt-0.5">
                    {duplicateMatches.map((match) => {
                      const matchAuthor = match.place.createdByUsername
                        ? `@${match.place.createdByUsername}`
                        : match.place.createdByName;
                      const matchDetails = [
                        match.place.city,
                        match.place.address,
                        `${matchAuthor} (${formatShortDate(match.place.createdAt)})`,
                        t(`form.duplicate_reason_${match.reason}`),
                      ]
                        .filter(Boolean)
                        .join(" • ");
                      return (
                        <p
                          key={match.place.id}
                          className="text-[11px] text-amber-800 dark:text-amber-300 font-medium leading-snug"
                        >
                          {t("data_health.duplicate_of", {
                            names: `${match.place.name} — ${matchDetails}`,
                          })}
                        </p>
                      );
                    })}
                  </div>
                )}
                {hasSameName && sameNameMatches.length > 0 && (
                  <div className="space-y-1 pt-0.5">
                    {sameNameMatches.map((match) => {
                      const matchAuthor = match.place.createdByUsername
                        ? `@${match.place.createdByUsername}`
                        : match.place.createdByName;
                      const matchDetails = [
                        match.place.city,
                        match.place.address,
                        `${matchAuthor} (${formatShortDate(match.place.createdAt)})`,
                      ]
                        .filter(Boolean)
                        .join(" • ");
                      return (
                        <p
                          key={match.place.id}
                          className="text-[11px] text-orange-800 dark:text-orange-300 font-medium leading-snug"
                        >
                          {t("data_health.same_name_of", {
                            names: `${match.place.name} — ${matchDetails}`,
                          })}
                        </p>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center flex-wrap">
                {hasSameName && onRequestMerge && (
                  <button
                    type="button"
                    onClick={() =>
                      onRequestMerge(
                        place,
                        oldestSameNameClusterId,
                        "group",
                        sameNameMatches.map((m) => m.place.id)
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-orange-500 hover:bg-orange-600 text-white transition cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">add_location_alt</span>
                    <span>
                      {t("data_health.group_branches_btn")}
                      {sameNameMatches.length >= 2 ? ` (${sameNameMatches.length + 1})` : ""}
                    </span>
                  </button>
                )}
                {hasDuplicates && onRequestMerge && (
                  <button
                    type="button"
                    onClick={() =>
                      onRequestMerge(
                        place,
                        oldestDuplicateClusterId,
                        "merge",
                        duplicateMatches.map((m) => m.place.id)
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">merge_type</span>
                    <span>
                      {t("data_health.merge_btn")}
                      {duplicateMatches.length >= 2 ? ` (${duplicateMatches.length + 1})` : ""}
                    </span>
                  </button>
                )}
                {isClosed && (
                  <button
                    type="button"
                    disabled={reopeningId === place.id}
                    onClick={() => handleReopenPlace(place.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">storefront</span>
                    <span>{t("data_health.reopen_btn")}</span>
                  </button>
                )}
                {(hasSameName || hasDuplicates) && onDismissMatches && (
                  <button
                    type="button"
                    disabled={dismissingId === place.id}
                    onClick={() =>
                      handleDismissRowMatches(place.id, sameNameMatches, duplicateMatches)
                    }
                    title={t("data_health.dismiss_title")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">
                      visibility_off
                    </span>
                    <span>{t("data_health.dismiss_btn")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingPlace(place)}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white transition cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm leading-none">edit</span>
                  <span>{t("common.edit")}</span>
                </button>
              </div>
            </div>
              );
            }
          )}
          </div>

          <PaginationBar
            currentPage={safePage}
            totalItems={visibleIssues.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel={t("pagination.places")}
            storageKey="data_health"
          />
        </>
      )}

      {editingPlace && (
        <EditPlaceModal
          place={editingPlace}
          occasionsList={occasionsList}
          availableTags={availableTags}
          isOpen={true}
          onClose={() => setEditingPlace(null)}
        />
      )}
    </div>
  );
}
