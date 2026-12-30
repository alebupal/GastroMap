"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { downloadBlob } from "@/lib/download-file";
import {
  bulkDeletePlacesAction,
  deletePlaceAction,
  dismissPlaceHealthMatchesAction,
  mergeMultiplePlacesAction,
  restorePlaceHealthMatchAction,
  undoBulkCopyAction,
  type DismissedPlaceMatch,
  type PlaceWithDetails,
} from "@/lib/actions/places";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { EditPlaceModal } from "@/components/places/EditPlaceModal";
import { BulkCopyPlacesModal } from "@/components/places/BulkCopyPlacesModal";
import { BulkAiAuditModal } from "./BulkAiAuditModal";
import { getAiStatusAction } from "@/lib/actions/ai";
import { TrashPlacesPanel } from "./TrashPlacesPanel";
import { DataHealthPanel } from "./DataHealthPanel";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { isValidGoogleMapsUrl } from "@/lib/maps";
import {
  buildDismissalPairKey,
  extractBrandBaseName,
  findDuplicateGroupsInSpace,
  findSameNameCandidatesInSpace,
} from "@/lib/place-identity";
import { parseCityCountry, findCountry } from "@/lib/location";
import { normalizeSearchText } from "@/lib/search";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

interface PlacesTableManagerProps {
  places: PlaceWithDetails[];
  initialDismissedMatches?: DismissedPlaceMatch[];
  occasionsList?: Array<{ id: string; name: string; icon: string }>;
  showSpaceColumn?: boolean;
  groupId?: string | null;
}

type PlaceSortField = "name" | "space" | "city" | "price" | "occasions" | "author" | "createdAt";

interface MergeSessionState {
  spaceGroupId: string | null;
  spaceOwnerId: string;
  primaryId: string;
  absorbedIds: string[];
  mode: "group" | "merge";
  finalName: string;
  finalNameDirty: boolean;
  search: string;
}

const PRICE_RANK: Record<string, number> = {
  "€": 1,
  "€€": 2,
  "€€€": 3,
  "€€€€": 4,
  "???": 5,
};

export function PlacesTableManager({
  places: initialPlaces,
  initialDismissedMatches = [],
  occasionsList = [],
  showSpaceColumn = true,
  groupId,
}: PlacesTableManagerProps) {
  const { t, locale } = useT();
  const { toast } = useToast();
  const router = useRouter();
  const [activeView, setActiveView] = useState<"active" | "health" | "trash">("active");
  const [placesList, setPlacesList] = useState<PlaceWithDetails[]>(initialPlaces);
  useEffect(() => {
    setPlacesList(initialPlaces);
  }, [initialPlaces]);
  const [dismissedMatches, setDismissedMatches] =
    useState<DismissedPlaceMatch[]>(initialDismissedMatches);
  useEffect(() => {
    setDismissedMatches(initialDismissedMatches);
  }, [initialDismissedMatches]);

  const dismissedKeySet = useMemo(
    () =>
      new Set(
        dismissedMatches.map((m) => buildDismissalPairKey(m.placeAId, m.placeBId, m.kind))
      ),
    [dismissedMatches]
  );

  const duplicateMap = useMemo(
    () => findDuplicateGroupsInSpace(placesList, dismissedKeySet),
    [placesList, dismissedKeySet]
  );
  const sameNameMap = useMemo(
    () => findSameNameCandidatesInSpace(placesList, dismissedKeySet),
    [placesList, dismissedKeySet]
  );

  async function handleDismissHealthMatches(pairs: DismissedPlaceMatch[]) {
    const res = await dismissPlaceHealthMatchesAction(pairs);
    if (res?.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    const added = res.dismissed || pairs;
    setDismissedMatches((prev) => {
      const map = new Map<string, DismissedPlaceMatch>();
      for (const item of prev) {
        map.set(buildDismissalPairKey(item.placeAId, item.placeBId, item.kind), item);
      }
      for (const item of added) {
        map.set(buildDismissalPairKey(item.placeAId, item.placeBId, item.kind), item);
      }
      return Array.from(map.values());
    });
    toast(t("data_health.dismissed_toast"), { kind: "success" });
    router.refresh();
  }

  async function handleRestoreHealthMatch(match: DismissedPlaceMatch) {
    const res = await restorePlaceHealthMatchAction(
      match.placeAId,
      match.placeBId,
      match.kind
    );
    if (res?.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    const targetKey = buildDismissalPairKey(match.placeAId, match.placeBId, match.kind);
    setDismissedMatches((prev) =>
      prev.filter(
        (m) => buildDismissalPairKey(m.placeAId, m.placeBId, m.kind) !== targetKey
      )
    );
    toast(t("data_health.restored_match_toast"), { kind: "success" });
    router.refresh();
  }
  const healthIssuesCount = useMemo(
    () =>
      placesList.filter(
        (p) =>
          duplicateMap.has(p.id) ||
          sameNameMap.has(p.id) ||
          Boolean(p.isClosed) ||
          Boolean(p.googleMapsUrl && !isValidGoogleMapsUrl(p.googleMapsUrl)) ||
          p.latitude == null ||
          p.longitude == null ||
          !p.occasions ||
          p.occasions.length === 0 ||
          !p.city?.trim()
      ).length,
    [placesList, duplicateMap, sameNameMap]
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiWebSearchEnabled, setAiWebSearchEnabled] = useState(false);
  const [showBulkAiAudit, setShowBulkAiAudit] = useState(false);
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);

  useEffect(() => {
    let active = true;
    getAiStatusAction()
      .then((status) => {
        if (active) {
          setAiEnabled(status.enabled);
          setAiWebSearchEnabled(Boolean(status.webSearchEnabled));
        }
      })
      .catch(() => {
        if (active) {
          setAiEnabled(false);
          setAiWebSearchEnabled(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  const [showBulkCopyModal, setShowBulkCopyModal] = useState(false);
  const [lastCopyBatch, setLastCopyBatch] = useState<{
    batchId: string;
    copiedCount: number;
    replacedCount: number;
    skippedCount: number;
    targetLabel: string;
  } | null>(null);
  const [undoingCopy, setUndoingCopy] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [spaceFilter, setSpaceFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [sortField, setSortField] = useState<PlaceSortField>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = useState(1);

  function toggleSort(field: PlaceSortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "createdAt" ? "desc" : "asc");
    }
    setCurrentPage(1);
  }
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [mergeSession, setMergeSession] = useState<MergeSessionState | null>(null);
  const [editingPlace, setEditingPlace] = useState<PlaceWithDetails | null>(null);

  // Lista única de espacios/grupos, países y ciudades filtradas
  const spaceOptions = useMemo(() => {
    const groupsMap = new Map<string, { name: string; icon: string; count: number }>();
    let personalCount = 0;

    placesList.forEach((p) => {
      if (!p.groupId) {
        personalCount++;
      } else {
        const cur = groupsMap.get(p.groupId);
        if (cur) {
          cur.count++;
        } else {
          groupsMap.set(p.groupId, {
            name: p.groupName || t("nav.my_groups"),
            icon: p.groupIcon || "🍻",
            count: 1,
          });
        }
      }
    });

    const opts = Array.from(groupsMap.entries())
      .sort((a, b) => a[1].name.localeCompare(b[1].name, "es", { sensitivity: "base" }))
      .map(([id, info]) => ({
        value: id,
        label: `${info.name} (${info.count})`,
        icon: info.icon,
      }));

    if (personalCount > 0) {
      opts.push({
        value: "personal",
        label: `${t("spaces.personal_map")} (${personalCount})`,
        icon: "🏠",
      });
    }

    return opts;
  }, [placesList, t]);

  const { allCountries, availableCities } = useMemo(() => {
    const cSet = new Set<string>();
    placesList.forEach((p) => {
      if (
        spaceFilter !== "all" &&
        (spaceFilter === "personal" ? p.groupId !== null : p.groupId !== spaceFilter)
      ) {
        return;
      }
      const parsed = parseCityCountry(p.city, p.address);
      const effectiveCountry = p.country || parsed.country;
      if (effectiveCountry) cSet.add(effectiveCountry);
    });
    const countries = Array.from(cSet).sort((a, b) => a.localeCompare(b));

    const citySet = new Set<string>();
    placesList.forEach((p) => {
      if (
        spaceFilter !== "all" &&
        (spaceFilter === "personal" ? p.groupId !== null : p.groupId !== spaceFilter)
      ) {
        return;
      }
      const parsed = parseCityCountry(p.city, p.address);
      const effectiveCountry = p.country || parsed.country;
      if (countryFilter === "all" || effectiveCountry === countryFilter) {
        if (parsed.city) citySet.add(parsed.city);
      }
    });
    const cities = Array.from(citySet).sort((a, b) => a.localeCompare(b));

    return { allCountries: countries, availableCities: cities };
  }, [placesList, spaceFilter, countryFilter]);

  const countryOptions = useMemo(() => {
    return allCountries.map((c) => {
      const countryData = findCountry(c);
      const isEn = locale === "en";
      const title = isEn && countryData ? countryData.nameEn : c;
      const subtitle = countryData ? (isEn ? countryData.name : countryData.nameEn) : undefined;
      return {
        value: c,
        label: title,
        icon: countryData?.flag || "🌍",
        subtitle: subtitle !== title ? subtitle : undefined,
      };
    });
  }, [allCountries, locale]);

  const cityOptions = useMemo(() => {
    return availableCities.map((city) => ({
      value: city,
      label: city,
      icon: "📍",
    }));
  }, [availableCities]);
  const availableTagsMemo = useMemo(
    () => Array.from(new Set(placesList.flatMap((p) => p.tags || []))),
    [placesList]
  );

  const incompleteCount = useMemo(
    () =>
      placesList.filter(
        (p) =>
          !p.priceRange ||
          p.priceRange === "???" ||
          !p.notes?.trim() ||
          !p.tags?.length
      ).length,
    [placesList]
  );

  // Sitios filtrados y ordenados en la tabla
  const filteredPlaces = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    const filtered = placesList.filter((p) => {
      if (
        spaceFilter !== "all" &&
        (spaceFilter === "personal" ? p.groupId !== null : p.groupId !== spaceFilter)
      ) {
        return false;
      }

      const parsed = parseCityCountry(p.city, p.address);
      const effectiveCountry = p.country || parsed.country;

      if (countryFilter !== "all" && effectiveCountry !== countryFilter) {
        return false;
      }
      if (cityFilter !== "all" && parsed.city !== cityFilter) {
        return false;
      }
      if (onlyIncomplete) {
        const missingPrice = !p.priceRange || p.priceRange === "???";
        const missingNotes = !p.notes || !p.notes.trim();
        const missingTags = !p.tags || p.tags.length === 0;
        if (!missingPrice && !missingNotes && !missingTags) return false;
      }

      if (!q) return true;
      const tokens = q.split(/\s+/).filter(Boolean);
      const searchableText = normalizeSearchText(
        [
          p.name,
          p.groupName || "",
          p.city || "",
          p.address || "",
          p.notes || "",
          p.privateNotes || "",
          p.createdByName || "",
          p.createdByUsername || "",
          p.createdByUsername ? `@${p.createdByUsername}` : "",
          ...p.tags,
          ...p.occasions,
          ...(p.commentsTexts || []),
          ...(p.commentAuthors || []),
        ].join(" ")
      );

      return (
        searchableText.includes(q) ||
        (tokens.length > 1 && tokens.every((tok) => searchableText.includes(tok)))
      );
    });

    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortField) {
        case "name":
          return a.name.localeCompare(b.name, "es", { sensitivity: "base" }) * dir;
        case "space": {
          const sa = a.groupId ? a.groupName || "" : t("spaces.personal_map");
          const sb = b.groupId ? b.groupName || "" : t("spaces.personal_map");
          const cmp = sa.localeCompare(sb, "es", { sensitivity: "base" }) * dir;
          return cmp !== 0 ? cmp : a.name.localeCompare(b.name, "es", { sensitivity: "base" });
        }
        case "city": {
          const ca = a.city || "";
          const cb = b.city || "";
          const cmp = ca.localeCompare(cb, "es", { sensitivity: "base" }) * dir;
          return cmp !== 0 ? cmp : a.name.localeCompare(b.name, "es", { sensitivity: "base" });
        }
        case "price": {
          const pa = PRICE_RANK[a.priceRange] ?? 9;
          const pb = PRICE_RANK[b.priceRange] ?? 9;
          return pa !== pb ? (pa - pb) * dir : a.name.localeCompare(b.name, "es", { sensitivity: "base" });
        }
        case "occasions": {
          const oa = a.occasions[0] || "";
          const ob = b.occasions[0] || "";
          const cmp = oa.localeCompare(ob, "es", { sensitivity: "base" }) * dir;
          return cmp !== 0 ? cmp : (a.occasions.length - b.occasions.length) * dir;
        }
        case "author": {
          const aa = a.createdByUsername || a.createdByName || "";
          const ab = b.createdByUsername || b.createdByName || "";
          return aa.localeCompare(ab, "es", { sensitivity: "base" }) * dir;
        }
        case "createdAt":
        default: {
          const ta = new Date(a.createdAt).getTime();
          const tb = new Date(b.createdAt).getTime();
          return (ta - tb) * dir;
        }
      }
    });
  }, [placesList, searchQuery, spaceFilter, countryFilter, cityFilter, onlyIncomplete, sortField, sortDir, t]);

  // Selección individual
  function toggleSelect(id: string) {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  }

  // Seleccionar / Deseleccionar todos los visibles de la página actual
  function toggleSelectAll() {
    const pageIds = paginatedPlaces.map((p) => p.id);
    const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
    const next = new Set(selectedIds);
    if (allPageSelected) {
      pageIds.forEach((id) => next.delete(id));
    } else {
      pageIds.forEach((id) => next.add(id));
    }
    setSelectedIds(next);
  }

  // Eliminación individual
  async function handleDeleteSingle(place: PlaceWithDetails) {
    if (!confirm(t("admin_places.delete_confirm", { name: place.name }))) return;

    setLoading(true);
    setStatusMessage(null);
    const res = await deletePlaceAction(place.id);
    setLoading(false);

    if (res.error) {
      setStatusMessage({ type: "error", text: res.error });
      toast(res.error, { kind: "error" });
    } else {
      setPlacesList((prev) => prev.filter((p) => p.id !== place.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(place.id);
        return next;
      });
      const msg = t("admin_places.delete_success", { name: place.name });
      setStatusMessage({ type: "success", text: msg });
      toast(msg, { kind: "success" });
    }
  }

  // Backup masivo de los sitios seleccionados
  async function handleBulkBackup() {
    const selectedPlaces = placesList.filter((p) => selectedIds.has(p.id));
    if (selectedPlaces.length === 0) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const jsonStr = JSON.stringify(selectedPlaces, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    await downloadBlob(blob, `gastromap-backup-sitios-${selectedPlaces.length}-${dateStamp}.json`);
  }

  // Eliminación masiva / en bloque
  async function handleBulkDelete() {
    const count = selectedIds.size;
    if (count === 0) return;

    const confirmMsg =
      count === 1
        ? t("admin_places.delete_bulk_confirm_single")
        : t("admin_places.delete_bulk_confirm", { count: String(count) });

    if (!confirm(confirmMsg)) {
      return;
    }

    setLoading(true);
    setStatusMessage(null);

    const idsArray = Array.from(selectedIds);
    const res = await bulkDeletePlacesAction(idsArray);
    setLoading(false);

    if (res.error) {
      setStatusMessage({ type: "error", text: res.error });
      toast(res.error, { kind: "error" });
    } else {
      setPlacesList((prev) => prev.filter((p) => !selectedIds.has(p.id)));
      setSelectedIds(new Set());
      const successMsg =
        count === 1
          ? t("admin_places.delete_bulk_success_single")
          : t("admin_places.delete_bulk_success", { count: String(count) });
      setStatusMessage({ type: "success", text: successMsg });
      toast(successMsg, { kind: "success" });
    }
  }

  function suggestFinalName(
    primary: PlaceWithDetails,
    mode: "group" | "merge",
    absorbedCount: number
  ): string {
    if (mode === "group" && absorbedCount >= 1) {
      const base = extractBrandBaseName(primary.name).trim();
      if (base.length >= 3 && base.length < primary.name.trim().length) {
        return base;
      }
    }
    return primary.name;
  }

  function openMergeSession(
    initialPlacesToCombine: PlaceWithDetails[],
    preferredPrimaryId?: string,
    defaultMode?: "group" | "merge"
  ) {
    if (initialPlacesToCombine.length === 0) return;
    const first = initialPlacesToCombine[0];
    const spaceGroupId = first.groupId;
    const spaceOwnerId = first.createdById;

    const uniqueMap = new Map<string, PlaceWithDetails>();
    for (const p of initialPlacesToCombine) {
      if (
        p.groupId === spaceGroupId &&
        (spaceGroupId !== null || p.createdById === spaceOwnerId)
      ) {
        uniqueMap.set(p.id, p);
      }
    }
    const uniquePlaces = Array.from(uniqueMap.values());
    if (uniquePlaces.length === 0) return;

    const sortedOldest = [...uniquePlaces].sort((a, b) => {
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });

    const primary =
      (preferredPrimaryId ? uniqueMap.get(preferredPrimaryId) : undefined) || sortedOldest[0];
    const absorbedIds = sortedOldest.filter((p) => p.id !== primary.id).map((p) => p.id);
    const effectiveMode: "group" | "merge" =
      defaultMode || (uniquePlaces.some((p) => sameNameMap.has(p.id)) ? "group" : "merge");

    setMergeSession({
      spaceGroupId,
      spaceOwnerId,
      primaryId: primary.id,
      absorbedIds,
      mode: effectiveMode,
      finalName: suggestFinalName(primary, effectiveMode, absorbedIds.length),
      finalNameDirty: false,
      search: "",
    });
  }

  function openRowMergeModal(place: PlaceWithDetails) {
    const sameMatches = sameNameMap.get(place.id) || [];
    const dupMatches = duplicateMap.get(place.id) || [];
    const related = [...sameMatches.map((m) => m.place), ...dupMatches.map((m) => m.place)];
    openMergeSession(
      [place, ...related],
      undefined,
      sameMatches.length > 0 ? "group" : "merge"
    );
  }

  function handleToggleMergeCandidate(placeId: string) {
    setMergeSession((prev) => {
      if (!prev || placeId === prev.primaryId) return prev;
      const exists = prev.absorbedIds.includes(placeId);
      const nextAbsorbed = exists
        ? prev.absorbedIds.filter((id) => id !== placeId)
        : [...prev.absorbedIds, placeId];
      const primary = placesList.find((p) => p.id === prev.primaryId);
      return {
        ...prev,
        absorbedIds: nextAbsorbed,
        finalName:
          !prev.finalNameDirty && primary
            ? suggestFinalName(primary, prev.mode, nextAbsorbed.length)
            : prev.finalName,
      };
    });
  }

  function handleMakeMergePrimary(placeId: string) {
    setMergeSession((prev) => {
      if (!prev || placeId === prev.primaryId) return prev;
      const nextAbsorbed = Array.from(
        new Set(prev.absorbedIds.filter((id) => id !== placeId).concat(prev.primaryId))
      );
      const nextPrimary = placesList.find((p) => p.id === placeId);
      return {
        ...prev,
        primaryId: placeId,
        absorbedIds: nextAbsorbed,
        finalName:
          !prev.finalNameDirty && nextPrimary
            ? suggestFinalName(nextPrimary, prev.mode, nextAbsorbed.length)
            : prev.finalName,
      };
    });
  }

  // Fusión o agrupación administrativa de uno o varios sitios en una ficha principal
  async function handleConfirmMerge() {
    if (!mergeSession || mergeSession.absorbedIds.length === 0) return;
    const primaryPlace = placesList.find((p) => p.id === mergeSession.primaryId);
    if (!primaryPlace) return;

    const keepAddressAsBranch = mergeSession.mode === "group";
    const cleanFinalName = mergeSession.finalName.trim();
    const effectiveName = cleanFinalName || primaryPlace.name;

    setLoading(true);
    setStatusMessage(null);
    const res = await mergeMultiplePlacesAction(
      mergeSession.primaryId,
      mergeSession.absorbedIds,
      {
        keepAddressAsBranch,
        finalName: cleanFinalName || undefined,
      }
    );
    setLoading(false);

    if (res.error) {
      setStatusMessage({ type: "error", text: res.error });
      toast(res.error, { kind: "error" });
    } else {
      const absorbedSet = new Set(mergeSession.absorbedIds);
      const totalCombined = mergeSession.absorbedIds.length + 1;
      setPlacesList((prev) =>
        prev
          .filter((p) => !absorbedSet.has(p.id))
          .map((p) => (p.id === mergeSession.primaryId ? { ...p, name: effectiveName } : p))
      );
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of mergeSession.absorbedIds) {
          next.delete(id);
        }
        return next;
      });
      const mergeMsg = keepAddressAsBranch
        ? t("admin_places.group_branches_multi_success", {
            count: totalCombined,
            target: effectiveName,
          })
        : t("admin_places.merge_multi_success", {
            count: mergeSession.absorbedIds.length,
            target: effectiveName,
          });
      setStatusMessage({
        type: "success",
        text: mergeMsg,
      });
      toast(mergeMsg, { kind: "success" });
      setMergeSession(null);
      router.refresh();
    }
  }

  const mergeModalData = useMemo(() => {
    if (!mergeSession) return null;
    const primaryPlace = placesList.find((p) => p.id === mergeSession.primaryId) || null;
    const absorbedSet = new Set(mergeSession.absorbedIds);
    const activeIds = [mergeSession.primaryId, ...mergeSession.absorbedIds];
    const detectedSameNameIds = new Set<string>();
    const detectedDupIds = new Set<string>();
    for (const id of activeIds) {
      for (const m of sameNameMap.get(id) || []) {
        detectedSameNameIds.add(m.place.id);
      }
      for (const m of duplicateMap.get(id) || []) {
        detectedDupIds.add(m.place.id);
      }
    }

    const q = normalizeSearchText(mergeSession.search);
    const candidates = placesList
      .filter((p) => {
        if (p.groupId !== mergeSession.spaceGroupId) return false;
        if (mergeSession.spaceGroupId === null && p.createdById !== mergeSession.spaceOwnerId) {
          return false;
        }
        if (!q) return true;
        return (
          normalizeSearchText(p.name).includes(q) ||
          (p.city && normalizeSearchText(p.city).includes(q)) ||
          (p.address && normalizeSearchText(p.address).includes(q))
        );
      })
      .sort((a, b) => {
        const rank = (item: PlaceWithDetails) => {
          if (item.id === mergeSession.primaryId) return 0;
          if (absorbedSet.has(item.id)) return 1;
          if (detectedSameNameIds.has(item.id) || detectedDupIds.has(item.id)) return 2;
          return 3;
        };
        const rA = rank(a);
        const rB = rank(b);
        if (rA !== rB) return rA - rB;
        return a.name.localeCompare(b.name, "es", { sensitivity: "base" });
      });

    return {
      primaryPlace,
      absorbedSet,
      detectedSameNameIds,
      detectedDupIds,
      candidates,
    };
  }, [mergeSession, placesList, sameNameMap, duplicateMap]);

  const selectedPlacesList = useMemo(
    () => placesList.filter((p) => selectedIds.has(p.id)),
    [placesList, selectedIds]
  );

  const canBulkGroupSelected = useMemo(() => {
    if (selectedPlacesList.length < 2) return false;
    const first = selectedPlacesList[0];
    return selectedPlacesList.every(
      (p) =>
        p.groupId === first.groupId &&
        (first.groupId !== null || p.createdById === first.createdById)
    );
  }, [selectedPlacesList]);

  const totalPages = Math.max(1, Math.ceil(filteredPlaces.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedPlaces = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredPlaces.slice(start, start + pageSize);
  }, [filteredPlaces, safePage, pageSize]);

  const allSelected =
    paginatedPlaces.length > 0 && paginatedPlaces.every((p) => selectedIds.has(p.id));

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 text-left">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <SegmentedTabs
          value={activeView}
          onChange={setActiveView}
          ariaLabel={t("admin_places.title")}
          items={[
            {
              id: "active",
              label: t("admin_places.active_tab"),
              icon: "storefront",
              badge: placesList.length,
            },
            {
              id: "health",
              label: t("data_health.tab_label"),
              icon: "health_and_safety",
              badge: healthIssuesCount,
            },
            {
              id: "trash",
              label: t("trash.tab_label"),
              icon: "delete_sweep",
            },
          ]}
        />
      </div>

      {activeView === "health" ? (
        <div className="gm-tab-in">
          <DataHealthPanel
            places={placesList}
            occasionsList={occasionsList}
            dismissedMatches={dismissedMatches}
            onDismissMatches={handleDismissHealthMatches}
            onRestoreMatch={handleRestoreHealthMatch}
            onRequestMerge={(
              duplicatePlace,
              suggestedPrimaryId,
              defaultMode,
              suggestedRelatedIds
            ) => {
              const placeMap = new Map(placesList.map((p) => [p.id, p]));
              const relatedPlaces = (suggestedRelatedIds || [])
                .map((id) => placeMap.get(id))
                .filter((p): p is PlaceWithDetails => Boolean(p));
              openMergeSession(
                [duplicatePlace, ...relatedPlaces],
                suggestedPrimaryId,
                defaultMode || (sameNameMap.has(duplicatePlace.id) ? "group" : "merge")
              );
            }}
          />
        </div>
      ) : activeView === "trash" ? (
        <div className="gm-tab-in">
          <TrashPlacesPanel
            groupId={groupId}
            onRestored={() => {
              if (typeof window !== "undefined") window.location.reload();
            }}
          />
        </div>
      ) : (
      <div className="w-full min-w-0 max-w-full space-y-4 gm-tab-in">
      {lastCopyBatch && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
          <span className="font-bold">
            {t("bulk_copy.result_banner", {
              copied: lastCopyBatch.copiedCount,
              replaced: lastCopyBatch.replacedCount,
              skipped: lastCopyBatch.skippedCount,
              target: lastCopyBatch.targetLabel,
            })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={undoingCopy}
              onClick={async () => {
                setUndoingCopy(true);
                const res = await undoBulkCopyAction(lastCopyBatch.batchId);
                setUndoingCopy(false);
                if (res.error) {
                  toast(res.error, { kind: "error" });
                } else {
                  toast(t("bulk_copy.undone_toast"), { kind: "success" });
                  setLastCopyBatch(null);
                  if (typeof window !== "undefined") window.location.reload();
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer transition disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-sm leading-none">undo</span>
              <span>{undoingCopy ? t("common.loading") : t("bulk_copy.undo_btn")}</span>
            </button>
            <button
              type="button"
              onClick={() => setLastCopyBatch(null)}
              className="text-xs opacity-60 hover:opacity-100 cursor-pointer px-1"
              aria-label={t("common.close")}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Barra de control y búsqueda */}
      <div className="w-full min-w-0 max-w-full overflow-x-hidden flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="min-w-0 w-full flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 flex-1">
          <div className="relative w-full min-w-0 sm:flex-1 sm:max-w-sm">
            <span className="material-symbols-outlined text-base text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none leading-none">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={t("admin_places.search_placeholder").replace(/^🔍\s*/, "")}
              className="w-full pl-9 pr-3 py-2 rounded-full text-base sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
            />
          </div>

          <div className="min-w-0 w-full grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2">
          {showSpaceColumn && spaceOptions.length > 0 && (
            <SearchableSelect
              value={spaceFilter}
              onChange={(val) => {
                setSpaceFilter(val);
                setCountryFilter("all");
                setCityFilter("all");
                setCurrentPage(1);
              }}
              options={spaceOptions}
              allOption={{
                value: "all",
                label: `${t("admin_places.all_spaces")} (${spaceOptions.length})`,
                icon: (
                  <span className="material-symbols-outlined text-base text-orange-600 leading-none">
                    workspaces
                  </span>
                ),
              }}
              searchPlaceholder={t("admin_places.search_space_placeholder")}
              className="w-full sm:w-auto sm:shrink-0"
              buttonClassName="w-full sm:w-auto bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-700"
            />
          )}

          {allCountries.length > 0 && (
            <SearchableSelect
              value={countryFilter}
              onChange={(val) => {
                setCountryFilter(val);
                setCityFilter("all");
                setCurrentPage(1);
              }}
              options={countryOptions}
              allOption={{
                value: "all",
                label: `${t("places.all_countries")} (${allCountries.length})`,
                icon: (
                  <span className="material-symbols-outlined text-base text-orange-600 leading-none">
                    public
                  </span>
                ),
              }}
              searchPlaceholder={t("location.country_placeholder")}
              className="w-full sm:w-auto sm:shrink-0"
              buttonClassName="w-full sm:w-auto bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-700"
            />
          )}

          {availableCities.length > 0 && (
            <SearchableSelect
              value={cityFilter}
              onChange={(val) => {
                setCityFilter(val);
                setCurrentPage(1);
              }}
              options={cityOptions}
              allOption={{
                value: "all",
                label: `${t("places.all_cities")} (${availableCities.length})`,
                icon: (
                  <span className="material-symbols-outlined text-base text-orange-600 leading-none">
                    location_city
                  </span>
                ),
              }}
              searchPlaceholder={t("location.city_placeholder")}
              className="w-full sm:w-auto sm:shrink-0"
              buttonClassName="w-full sm:w-auto bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-700"
            />
          )}

          <button
            type="button"
            onClick={() => {
              setOnlyIncomplete((prev) => !prev);
              setCurrentPage(1);
            }}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer w-full sm:w-auto sm:shrink-0 ${
              onlyIncomplete
                ? "bg-amber-500/15 border-amber-500/60 text-amber-800 dark:text-amber-300"
                : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400"
            }`}
          >
            <span className="material-symbols-outlined text-[15px] leading-none">
              assignment_late
            </span>
            <span>
              {t("admin_places.incomplete_filter")} ({incompleteCount})
            </span>
          </button>
          </div>
        </div>

        {/* Acciones por lote */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-between sm:justify-end">
          {selectedIds.size > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowBulkCopyModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 transition cursor-pointer shadow-xs"
              >
                <span className="material-symbols-outlined text-sm leading-none">library_add</span>
                <span>{t("bulk_copy.btn_copy_to", { count: selectedIds.size })}</span>
              </button>

              {canBulkGroupSelected && (
                <button
                  type="button"
                  onClick={() => openMergeSession(selectedPlacesList, undefined, "group")}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition cursor-pointer disabled:opacity-50 shadow-xs"
                >
                  <span className="material-symbols-outlined text-sm leading-none">
                    add_location_alt
                  </span>
                  <span>{t("admin_places.bulk_group_btn", { count: selectedIds.size })}</span>
                </button>
              )}

              {aiEnabled && (
                <button
                  type="button"
                  onClick={() => setShowBulkAiAudit(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition cursor-pointer shadow-xs"
                >
                  <span className="material-symbols-outlined text-sm leading-none">auto_awesome</span>
                  <span>{t("bulk_ai_audit.btn").replace("{count}", String(selectedIds.size))}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleBulkBackup}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white transition cursor-pointer shadow-md shadow-orange-600/20"
                title={t("admin_places.bulk_backup_title")}
              >
                <span className="material-symbols-outlined text-sm leading-none">download</span>
                <span>{t("admin_places.bulk_backup", { count: selectedIds.size })}</span>
              </button>

              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition cursor-pointer disabled:opacity-50 shadow-md shadow-red-600/20"
              >
                <span className="material-symbols-outlined text-sm leading-none">delete</span>
                <span>{t("admin_places.delete_selected")} ({selectedIds.size})</span>
              </button>
            </>
          )}

          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            {t("admin_places.showing_of", { filtered: String(filteredPlaces.length), total: String(placesList.length) })}
          </span>
        </div>
      </div>

      {/* Mensajes de estado */}
      {statusMessage && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between ${statusMessage.type === "success"
            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/50"
            : "bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-400 border border-red-200 dark:border-red-900/50"
            }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs opacity-60 hover:opacity-100 cursor-pointer ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* Vista Móvil: Tarjetas Responsive (< md) */}
      <div className="block md:hidden space-y-2.5">
        {paginatedPlaces.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-xs text-slate-600 dark:text-slate-400 font-semibold">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                className="rounded border-slate-300 dark:border-slate-700 text-amber-500 focus:ring-orange-500"
              />
              <span>{t("admin_places.col_select_all")}</span>
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={sortField}
                onChange={(e) => {
                  const next = e.target.value as PlaceSortField;
                  setSortField(next);
                  setSortDir(next === "createdAt" ? "desc" : "asc");
                  setCurrentPage(1);
                }}
                aria-label={t("common.sort_by")}
                className="px-2 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
              >
                <option value="createdAt">{t("common.sort_date")}</option>
                <option value="name">{t("admin_places.col_place")}</option>
                {showSpaceColumn && <option value="space">{t("spaces.belonging_space")}</option>}
                <option value="city">{t("admin_places.col_city")}</option>
                <option value="price">{t("admin_places.col_price")}</option>
                <option value="author">{t("admin_places.col_author")}</option>
              </select>
              <button
                type="button"
                onClick={() => setSortDir((prev) => (prev === "asc" ? "desc" : "asc"))}
                className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                aria-label={t("common.sort_by")}
              >
                <span className="material-symbols-outlined text-sm leading-none block">
                  {sortDir === "asc" ? "arrow_upward" : "arrow_downward"}
                </span>
              </button>
            </div>
          </div>
        )}

        {paginatedPlaces.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs bg-white dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-800">
            {t("admin_places.empty_search")}
          </div>
        ) : (
          paginatedPlaces.map((place) => {
            const isChecked = selectedIds.has(place.id);
            const hasCoords = place.latitude != null && place.longitude != null;

            return (
              <div
                key={`m-${place.id}`}
                className={`p-3.5 rounded-2xl border transition space-y-2.5 ${isChecked
                  ? "bg-amber-500/10 border-amber-500/40"
                  : "bg-white dark:bg-slate-900/50 border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleSelect(place.id)}
                      className="mt-1 rounded border-slate-300 dark:border-slate-700 text-amber-500 focus:ring-orange-500 cursor-pointer"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {place.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {place.city || "—"}{place.address ? ` • ${place.address}` : ""}
                      </div>
                    </div>
                  </div>
                  <span className="font-bold text-emerald-800 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/40 px-2 py-0.5 rounded text-xs shrink-0">
                    {place.priceRange}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {place.occasions.map((occ) => (
                    <span
                      key={occ}
                      className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-700 dark:text-slate-300 font-semibold border border-slate-200 dark:border-slate-700/60"
                    >
                      {occ}
                    </span>
                  ))}
                  {hasCoords ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-blue-600 dark:text-blue-400 font-mono font-semibold ml-auto">
                      <span className="material-symbols-outlined text-xs leading-none">location_on</span>
                      <span>{place.latitude?.toFixed(3)}, {place.longitude?.toFixed(3)}</span>
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-400 dark:text-slate-600 ml-auto">
                      {t("admin_places.no_coords")}
                    </span>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[11px] text-slate-400 truncate min-w-0">
                    {place.createdByUsername === "usuario_eliminado" ? (
                      <span className="italic">👻 @usuario_eliminado</span>
                    ) : (
                      `@${place.createdByUsername || place.createdByName.toLowerCase().replace(/\s+/g, "")}`
                    )}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {place.googleMapsUrl && (
                      <a
                        href={place.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-blue-500 text-xs font-semibold flex items-center gap-0.5"
                      >
                        Maps ↗
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingPlace(place)}
                      disabled={loading}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-orange-600 text-xs font-semibold cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm leading-none">edit</span>
                      <span>{t("common.edit")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openRowMergeModal(place)}
                      disabled={loading || placesList.length < 2}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-amber-600 text-xs font-semibold cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm leading-none">merge</span>
                      <span>{t("admin_places.merge_btn")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSingle(place)}
                      disabled={loading}
                      aria-label={t("admin_places.delete_title")}
                      className="inline-flex items-center justify-center p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-base leading-none">delete</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Tabla de Sitios para Pantallas Medianas y Grandes (hidden md:block) */}
      <div className="hidden md:block w-full min-w-0 max-w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 overflow-hidden shadow-xs">
        <div className="w-full max-w-full overflow-x-auto overflow-y-auto max-h-[70vh] overscroll-contain">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300 min-w-[880px]">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="p-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 dark:border-slate-700 text-amber-500 focus:ring-orange-500 cursor-pointer"
                    title={t("admin_places.col_select_all")}
                  />
                </th>
                <th className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("name")}
                    className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer hover:text-orange-600 transition ${
                      sortField === "name" ? "text-orange-600 dark:text-orange-400" : ""
                    }`}
                  >
                    <span>{t("admin_places.col_place")}</span>
                    <span className="material-symbols-outlined text-[14px] leading-none">
                      {sortField === "name"
                        ? sortDir === "asc"
                          ? "arrow_upward"
                          : "arrow_downward"
                        : "unfold_more"}
                    </span>
                  </button>
                </th>
                {showSpaceColumn && (
                  <th className="p-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("space")}
                      className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer hover:text-orange-600 transition ${
                        sortField === "space" ? "text-orange-600 dark:text-orange-400" : ""
                      }`}
                    >
                      <span>{t("admin_places.col_space")}</span>
                      <span className="material-symbols-outlined text-[14px] leading-none">
                        {sortField === "space"
                          ? sortDir === "asc"
                            ? "arrow_upward"
                            : "arrow_downward"
                          : "unfold_more"}
                      </span>
                    </button>
                  </th>
                )}
                <th className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("city")}
                    className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer hover:text-orange-600 transition ${
                      sortField === "city" ? "text-orange-600 dark:text-orange-400" : ""
                    }`}
                  >
                    <span>{t("admin_places.col_city")}</span>
                    <span className="material-symbols-outlined text-[14px] leading-none">
                      {sortField === "city"
                        ? sortDir === "asc"
                          ? "arrow_upward"
                          : "arrow_downward"
                        : "unfold_more"}
                    </span>
                  </button>
                </th>
                <th className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("price")}
                    className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer hover:text-orange-600 transition ${
                      sortField === "price" ? "text-orange-600 dark:text-orange-400" : ""
                    }`}
                  >
                    <span>{t("admin_places.col_price")}</span>
                    <span className="material-symbols-outlined text-[14px] leading-none">
                      {sortField === "price"
                        ? sortDir === "asc"
                          ? "arrow_upward"
                          : "arrow_downward"
                        : "unfold_more"}
                    </span>
                  </button>
                </th>
                <th className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("occasions")}
                    className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer hover:text-orange-600 transition ${
                      sortField === "occasions" ? "text-orange-600 dark:text-orange-400" : ""
                    }`}
                  >
                    <span>{t("admin_places.col_occasions")}</span>
                    <span className="material-symbols-outlined text-[14px] leading-none">
                      {sortField === "occasions"
                        ? sortDir === "asc"
                          ? "arrow_upward"
                          : "arrow_downward"
                        : "unfold_more"}
                    </span>
                  </button>
                </th>
                <th className="p-3">{t("admin_places.col_gps")}</th>
                <th className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("author")}
                    className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer hover:text-orange-600 transition ${
                      sortField === "author" ? "text-orange-600 dark:text-orange-400" : ""
                    }`}
                  >
                    <span>{t("admin_places.col_author")}</span>
                    <span className="material-symbols-outlined text-[14px] leading-none">
                      {sortField === "author"
                        ? sortDir === "asc"
                          ? "arrow_upward"
                          : "arrow_downward"
                        : "unfold_more"}
                    </span>
                  </button>
                </th>
                <th className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("createdAt")}
                    className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer hover:text-orange-600 transition ${
                      sortField === "createdAt" ? "text-orange-600 dark:text-orange-400" : ""
                    }`}
                  >
                    <span>{t("common.sort_date")}</span>
                    <span className="material-symbols-outlined text-[14px] leading-none">
                      {sortField === "createdAt"
                        ? sortDir === "asc"
                          ? "arrow_upward"
                          : "arrow_downward"
                        : "unfold_more"}
                    </span>
                  </button>
                </th>
                <th className="p-3 text-right">{t("admin_places.col_action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {paginatedPlaces.length === 0 ? (
                <tr>
                  <td colSpan={showSpaceColumn ? 10 : 9} className="p-8 text-center text-slate-500 text-xs">
                    {t("admin_places.empty_search")}
                  </td>
                </tr>
              ) : (
                paginatedPlaces.map((place) => {
                  const isChecked = selectedIds.has(place.id);
                  const hasCoords = place.latitude != null && place.longitude != null;

                  return (
                    <tr
                      key={place.id}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition ${isChecked ? "bg-amber-500/10 dark:bg-amber-500/10" : ""
                        }`}
                    >
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelect(place.id)}
                          className="rounded border-slate-300 dark:border-slate-700 text-amber-500 focus:ring-orange-500 cursor-pointer"
                        />
                      </td>

                      <td className="p-3 max-w-[220px]">
                        <div className="font-bold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5">
                          <span className="truncate">{place.name}</span>
                          {(place.extraLocations?.length || 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[10px] font-bold shrink-0">
                              📍 {1 + (place.extraLocations?.length || 0)}
                            </span>
                          )}
                        </div>
                        {place.address && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{place.address}</div>
                        )}
                      </td>

                      {showSpaceColumn && (
                        <td className="p-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-900/50">
                            <span>{place.groupId ? place.groupIcon || "🍻" : "🏠"}</span>
                            <span className="truncate max-w-[110px]">
                              {place.groupId ? place.groupName || t("nav.my_groups") : t("spaces.personal_short")}
                            </span>
                          </span>
                        </td>
                      )}

                      <td className="p-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {place.city || <span className="text-slate-400 dark:text-slate-600">—</span>}
                      </td>

                      <td className="p-3 whitespace-nowrap">
                        <span className="font-bold text-emerald-800 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/40 px-1.5 py-0.5 rounded text-[11px]">
                          {place.priceRange}
                        </span>
                      </td>

                      <td className="p-3">
                        <div className="flex items-center gap-1 flex-wrap max-w-xs">
                          {place.occasions.map((occ) => (
                            <span
                              key={occ}
                              className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-700 dark:text-slate-300 font-semibold border border-slate-200 dark:border-slate-700/60"
                            >
                              {occ}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="p-3 whitespace-nowrap">
                        {hasCoords ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 font-semibold">
                            <span className="material-symbols-outlined text-sm leading-none">location_on</span>
                            <span>{place.latitude?.toFixed(3)}, {place.longitude?.toFixed(3)}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-600 text-[11px]">{t("admin_places.no_coords")}</span>
                        )}
                      </td>

                      <td className="p-3 whitespace-nowrap text-slate-500 dark:text-slate-400 text-[11px]">
                        {place.createdByUsername === "usuario_eliminado" ? (
                          <span className="italic text-slate-400 dark:text-slate-500">
                            👻 @usuario_eliminado
                          </span>
                        ) : (
                          `@${place.createdByUsername || place.createdByName.toLowerCase().replace(/\s+/g, "")}`
                        )}
                      </td>

                      <td className="p-3 whitespace-nowrap text-slate-500 dark:text-slate-400 text-[11px]">
                        {new Date(place.createdAt).toLocaleDateString(
                          locale === "en" ? "en-GB" : "es-ES",
                          { day: "2-digit", month: "short", year: "numeric" }
                        )}
                      </td>

                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {place.googleMapsUrl && (
                            <a
                              href={place.googleMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-slate-400 hover:text-blue-500 text-xs transition"
                              title={t("admin_places.open_maps")}
                            >
                              ↗
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingPlace(place)}
                            disabled={loading}
                            className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-orange-600 transition cursor-pointer disabled:opacity-40"
                            title={t("admin_places.edit_title")}
                            aria-label={t("admin_places.edit_title")}
                          >
                            <span className="material-symbols-outlined text-[15px] leading-none">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openRowMergeModal(place)}
                            disabled={loading || placesList.length < 2}
                            className="p-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-200 transition cursor-pointer disabled:opacity-40"
                            title={t("admin_places.merge_title")}
                            aria-label={t("admin_places.merge_title")}
                          >
                            <span className="material-symbols-outlined text-[15px] leading-none">merge</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSingle(place)}
                            disabled={loading}
                            className="p-1 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 hover:bg-red-200 transition cursor-pointer disabled:opacity-40"
                            title={t("admin_places.delete_title")}
                            aria-label={t("admin_places.delete_title")}
                          >
                            <span className="material-symbols-outlined text-[15px] leading-none">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Paginación de tabla de sitios */}
      <PaginationBar
        currentPage={safePage}
        totalItems={filteredPlaces.length}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        itemLabel={t("pagination.places")}
        storageKey="places"
      />

      {/* Modal de edición administrativa del establecimiento */}
      {editingPlace && (
        <EditPlaceModal
          place={editingPlace}
          occasionsList={occasionsList}
          availableTags={availableTagsMemo}
          isOpen={true}
          onClose={() => setEditingPlace(null)}
          canReassignAuthor={true}
        />
      )}

      {/* Modal de auditoría IA masiva */}
      {showBulkAiAudit && (
        <BulkAiAuditModal
          isOpen={true}
          onClose={() => setShowBulkAiAudit(false)}
          places={selectedPlacesList}
          availableTags={availableTagsMemo}
          occasionsList={occasionsList}
          useWebSearch={aiWebSearchEnabled}
          onPlaceUpdated={(updated) => {
            setPlacesList((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          }}
        />
      )}

      {/* Modal de copia masiva a otro espacio */}
      <BulkCopyPlacesModal
        isOpen={showBulkCopyModal}
        placeIds={Array.from(selectedIds)}
        onClose={() => setShowBulkCopyModal(false)}
        onCompleted={(res) => {
          setLastCopyBatch(res);
          setSelectedIds(new Set());
          toast(
            t("bulk_copy.result_banner", {
              copied: res.copiedCount,
              replaced: res.replacedCount,
              skipped: res.skippedCount,
              target: res.targetLabel,
            }),
            { kind: "success" }
          );
        }}
      />
      </div>
      )}

      {/* Modal de agrupación y fusión múltiple (disponible desde Salud de datos, fila o selección en lote) */}
      {mergeSession && mergeModalData && (
        <div className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm gm-backdrop-in">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-3.5 text-left max-h-[94dvh] sm:max-h-[90dvh] flex flex-col gm-modal-in">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>{mergeSession.mode === "group" ? "📍" : "🔀"}</span>
                  <span>{t("admin_places.group_modal_title")}</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t("admin_places.merge_multi_summary", {
                    count: mergeSession.absorbedIds.length,
                    total: mergeSession.absorbedIds.length + 1,
                  })}
                </p>
                {mergeModalData.primaryPlace && (
                  <p className="text-[11px] text-orange-700 dark:text-orange-300 font-semibold mt-0.5 truncate">
                    ★ {mergeModalData.primaryPlace.name}
                    {mergeModalData.primaryPlace.city ? ` (${mergeModalData.primaryPlace.city})` : ""}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMergeSession(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setMergeSession((prev) => {
                    if (!prev) return null;
                    const primary = placesList.find((p) => p.id === prev.primaryId);
                    return {
                      ...prev,
                      mode: "group",
                      finalName:
                        !prev.finalNameDirty && primary
                          ? suggestFinalName(primary, "group", prev.absorbedIds.length)
                          : prev.finalName,
                    };
                  })
                }
                className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                  mergeSession.mode === "group"
                    ? "bg-orange-50 dark:bg-orange-950/50 border-orange-500 text-orange-900 dark:text-orange-100 ring-1 ring-orange-500/40"
                    : "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                <div className="text-xs font-extrabold flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm leading-none text-orange-600">
                    add_location_alt
                  </span>
                  <span>{t("admin_places.mode_group_title")}</span>
                </div>
                <p className="text-[10.5px] opacity-80 mt-0.5 leading-snug">
                  {t("admin_places.mode_group_desc")}
                </p>
              </button>
              <button
                type="button"
                onClick={() =>
                  setMergeSession((prev) => {
                    if (!prev) return null;
                    const primary = placesList.find((p) => p.id === prev.primaryId);
                    return {
                      ...prev,
                      mode: "merge",
                      finalName:
                        !prev.finalNameDirty && primary
                          ? suggestFinalName(primary, "merge", prev.absorbedIds.length)
                          : prev.finalName,
                    };
                  })
                }
                className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                  mergeSession.mode === "merge"
                    ? "bg-amber-50 dark:bg-amber-950/50 border-amber-500 text-amber-900 dark:text-amber-100 ring-1 ring-amber-500/40"
                    : "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                <div className="text-xs font-extrabold flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm leading-none text-amber-600">
                    merge_type
                  </span>
                  <span>{t("admin_places.mode_merge_title")}</span>
                </div>
                <p className="text-[10.5px] opacity-80 mt-0.5 leading-snug">
                  {t("admin_places.mode_merge_desc")}
                </p>
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {t("admin_places.final_name_label")}
              </label>
              <input
                type="text"
                value={mergeSession.finalName}
                onChange={(e) =>
                  setMergeSession((prev) =>
                    prev ? { ...prev, finalName: e.target.value, finalNameDirty: true } : null
                  )
                }
                placeholder={t("admin_places.final_name_placeholder")}
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>

            <div className="space-y-2 flex-1 overflow-hidden flex flex-col min-h-0">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {t("admin_places.select_places_label")}
              </label>
              <input
                type="text"
                value={mergeSession.search}
                onChange={(e) =>
                  setMergeSession((prev) => (prev ? { ...prev, search: e.target.value } : null))
                }
                placeholder={t("admin_places.merge_modal_search")}
                className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
              <div className="overflow-y-auto max-h-60 space-y-1.5 pr-1">
                {mergeModalData.candidates.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">
                    {t("admin_places.merge_modal_no_candidates")}
                  </p>
                ) : (
                  mergeModalData.candidates.map((cand) => {
                    const isPrimary = cand.id === mergeSession.primaryId;
                    const isIncluded = mergeModalData.absorbedSet.has(cand.id);
                    const isDetectedSameName = mergeModalData.detectedSameNameIds.has(cand.id);
                    const isDetectedDup = mergeModalData.detectedDupIds.has(cand.id);
                    return (
                      <div
                        key={cand.id}
                        className={`w-full p-2.5 rounded-xl border text-xs transition flex items-center justify-between gap-2 ${
                          isPrimary
                            ? "bg-orange-50 dark:bg-orange-950/40 border-orange-500 text-orange-950 dark:text-orange-100 ring-1 ring-orange-500/30"
                            : isIncluded
                            ? "bg-amber-500/15 border-amber-500 text-amber-950 dark:text-amber-100"
                            : "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => !isPrimary && handleToggleMergeCandidate(cand.id)}
                          className={`min-w-0 flex-1 text-left flex items-start gap-2 ${
                            isPrimary ? "cursor-default" : "cursor-pointer"
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 text-[10px] font-black ${
                              isPrimary
                                ? "bg-orange-600 border-orange-600 text-white"
                                : isIncluded
                                ? "bg-amber-500 border-amber-500 text-white"
                                : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                            }`}
                          >
                            {isPrimary ? "★" : isIncluded ? "✓" : ""}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="truncate font-bold">{cand.name}</span>
                              {isPrimary && (
                                <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-extrabold bg-orange-600 text-white shrink-0">
                                  {t("admin_places.primary_badge")}
                                </span>
                              )}
                              {!isPrimary && isDetectedSameName && (
                                <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-200 shrink-0">
                                  🏪 {t("data_health.issue_same_name")}
                                </span>
                              )}
                              {!isPrimary && isDetectedDup && (
                                <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 shrink-0">
                                  🔀 {t("data_health.issue_duplicates")}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {cand.city || "—"}
                              {cand.address ? ` • ${cand.address}` : ""}
                            </div>
                            <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                              {cand.createdByUsername ? `@${cand.createdByUsername}` : cand.createdByName}
                              {" • "}
                              {new Date(cand.createdAt).toLocaleDateString(
                                locale === "en" ? "en-GB" : "es-ES",
                                { day: "2-digit", month: "short", year: "numeric" }
                              )}
                            </div>
                          </div>
                        </button>
                        {!isPrimary && (
                          <button
                            type="button"
                            onClick={() => handleMakeMergePrimary(cand.id)}
                            title={t("admin_places.make_primary_btn")}
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-orange-500 hover:text-orange-600 transition cursor-pointer shrink-0"
                          >
                            <span className="material-symbols-outlined text-xs leading-none">star</span>
                            <span className="hidden sm:inline">{t("admin_places.make_primary_btn")}</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMergeSession(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                {t("admin_places.cancel")}
              </button>
              <button
                type="button"
                onClick={handleConfirmMerge}
                disabled={loading || mergeSession.absorbedIds.length === 0}
                className="flex-1 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black transition cursor-pointer disabled:opacity-40"
              >
                {loading
                  ? t("admin_places.merging")
                  : mergeSession.mode === "group"
                  ? `📍 ${t("admin_places.confirm_group_multi_btn", {
                      count: mergeSession.absorbedIds.length + 1,
                    })}`
                  : `🔀 ${t("admin_places.confirm_merge_multi_btn", {
                      count: mergeSession.absorbedIds.length + 1,
                    })}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
