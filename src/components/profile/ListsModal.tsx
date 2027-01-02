"use client";

import { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  getMyListsAction,
  getListItemsAction,
  getListEditorDataAction,
  createListAction,
  updateListAction,
  deleteListAction,
  duplicateListAction,
  togglePlaceInListAction,
  syncListPlacesAction,
  reorderListItemsAction,
  updateListItemMetaAction,
  type UserPlaceListSummary,
  type ListPlaceItemDetail,
  type ListEditorData,
} from "@/lib/actions/lists";
import type { StoryTheme } from "@/lib/share-card-image";
import {
  downloadGastromapFile,
  buildGastromapViewUrl,
} from "@/lib/gastromap-format";
import { ExportTripCalendarModal } from "@/components/places/ExportTripCalendarModal";
import { SITE_URL } from "@/lib/site-config";
import {
  hasActiveListFilters,
  matchesListFilterCriteria,
  summarizeListFilterCriteria,
  type ListFilterCriteria,
} from "@/lib/list-filters";
import { resolveFilterCity } from "@/lib/location";
import { ListBulkPlacesTable } from "./lists/ListBulkPlacesTable";
import { ListFilterEditorPanel } from "./lists/ListFilterEditorPanel";
import { optimizeStopsByProximity, buildGoogleMapsRouteUrl } from "@/lib/route-order";
import {
  getOfflineListSnapshots,
  precacheOfflineListRoutes,
  removeOfflineListSnapshot,
  saveOfflineListSnapshot,
  type OfflineListSnapshot,
} from "@/lib/offline-lists";
import { OccasionIcon } from "@/components/ui/OccasionIcon";
import { getAiStatusAction, planItineraryDaysWithAiAction } from "@/lib/actions/ai";
import { copyText, shareOrCopy } from "@/lib/clipboard";
import { useT } from "@/lib/i18n/client";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { downloadBlob } from "@/lib/download-file";
import { useAppMode } from "@/lib/app-mode";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle, DraggableSheet } from "@/components/ui/BottomSheet";
import { HelpTip } from "@/components/ui/HelpTip";

interface ListsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PRICE_OPTIONS = ["€", "€€", "€€€", "€€€€"];

export function ListsModal({ isOpen, onClose }: ListsModalProps) {
  const { t } = useT();
  const { canSharePublicLinks } = useAppMode();
  const { toast } = useToast();
  const router = useRouter();
  const sheet = useSwipeToClose(onClose, { disabled: !isOpen });

  const [lists, setLists] = useState<UserPlaceListSummary[]>([]);
  const [loading, setLoading] = useState(false);

  // Crear nueva lista manual básica
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPublic, setNewPublic] = useState(true);
  const [creating, setCreating] = useState(false);

  // Lista desplegada y sus paradas
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [openMenuListId, setOpenMenuListId] = useState<string | null>(null);
  const [listMenuPos, setListMenuPos] = useState<{ top?: number; bottom?: number; right?: number } | null>(null);
  const [openExportListId, setOpenExportListId] = useState<string | null>(null);
  const [itemsByList, setItemsByList] = useState<Record<string, ListPlaceItemDetail[]>>({});
  const [loadingItemsId, setLoadingItemsId] = useState<string | null>(null);

  // Edición de nombre/descripción
  const [editingId, setEditingId] = useState<string | null>(null);
  const [listToDelete, setListToDelete] = useState<UserPlaceListSummary | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Editor rápido de día/nota de itinerario por parada
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [metaDayDraft, setMetaDayDraft] = useState("");
  const [metaNoteDraft, setMetaNoteDraft] = useState("");
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiPlanDays, setAiPlanDays] = useState<2 | 3>(2);
  const [aiPlanningListId, setAiPlanningListId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    getAiStatusAction()
      .then((s) => {
        if (active) setAiEnabled(s.enabled);
      })
      .catch(() => {
        if (active) setAiEnabled(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  async function handlePlanListWithAi(listId: string) {
    const items = itemsByList[listId] || [];
    if (!aiEnabled || aiPlanningListId || items.length < 2) return;
    setAiPlanningListId(listId);
    try {
      const res = await planItineraryDaysWithAiAction({
        days: aiPlanDays,
        places: items.map((it) => ({
          id: it.placeId,
          name: it.name,
          city: [it.city, it.address].filter(Boolean).join(", "),
          tags: it.tags || [],
        })),
      });
      if (res.error || !res.plan || res.plan.length === 0) {
        toast(res.error || t("lists.ai_plan_error"), { kind: "error" });
        return;
      }
      const planMap = new Map(res.plan.map((p) => [p.placeId, p]));
      await Promise.all(
        res.plan.map((entry) =>
          updateListItemMetaAction(listId, entry.placeId, {
            dayLabel: entry.dayLabel || null,
            note: entry.stopNote || null,
          })
        )
      );
      setItemsByList((prev) => ({
        ...prev,
        [listId]: (prev[listId] || []).map((it) => {
          const p = planMap.get(it.placeId);
          if (!p) return it;
          return {
            ...it,
            dayLabel: p.dayLabel || it.dayLabel,
            note: p.stopNote || it.note,
          };
        }),
      }));
      toast(t("lists.ai_plan_done", { days: aiPlanDays }), { kind: "success" });
    } catch {
      toast(t("lists.ai_plan_error"), { kind: "error" });
    } finally {
      setAiPlanningListId(null);
    }
  }
  const [savingMeta, setSavingMeta] = useState(false);

  // Datos compartidos del editor (candidatos + taxonomía del espacio)
  const [editorDataByList, setEditorDataByList] = useState<Record<string, ListEditorData>>({});
  const [loadingEditorId, setLoadingEditorId] = useState<string | null>(null);

  // Modo 1: Tabla de administración masiva (añadir/quitar varios a la vez)
  const [tableListId, setTableListId] = useState<string | null>(null);
  const [tableSearch, setTableSearch] = useState("");
  const [tableCity, setTableCity] = useState("");
  const [tableOccasion, setTableOccasion] = useState("");
  const [tableStatus, setTableStatus] = useState<"all" | "in" | "out">("all");
  const [draftSelectedIds, setDraftSelectedIds] = useState<Set<string>>(new Set());
  const [savingTableId, setSavingTableId] = useState<string | null>(null);

  // Modo 2: Editor de filtros de autolista
  const [filterListId, setFilterListId] = useState<string | null>(null);
  const [draftIsAuto, setDraftIsAuto] = useState(false);
  const [draftCriteria, setDraftCriteria] = useState<ListFilterCriteria>({});
  const [savingFilterId, setSavingFilterId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [busyExportListId, setBusyExportListId] = useState<string | null>(null);
  const [tooLongListIds, setTooLongListIds] = useState<Record<string, boolean>>({});
  const [storyPickerListId, setStoryPickerListId] = useState<string | null>(null);
  const [tripCalendarTarget, setTripCalendarTarget] = useState<{
    name: string;
    items: ListPlaceItemDetail[];
  } | null>(null);
  const [offlineSnapshots, setOfflineSnapshots] = useState<Record<string, OfflineListSnapshot>>({});
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const [preparingOfflineId, setPreparingOfflineId] = useState<string | null>(null);

  async function loadLists() {
    setLoading(true);
    const localSnaps = getOfflineListSnapshots();
    setOfflineSnapshots(localSnaps);
    try {
      const data = await getMyListsAction();
      setLists(data);
      setIsOfflineFallback(false);
    } catch {
      const fallbackLists = Object.values(localSnaps).map((s) => s.list);
      const fallbackItems: Record<string, ListPlaceItemDetail[]> = {};
      for (const snap of Object.values(localSnaps)) {
        fallbackItems[snap.list.id] = snap.items;
      }
      setLists(fallbackLists);
      setItemsByList((prev) => ({ ...prev, ...fallbackItems }));
      setIsOfflineFallback(true);
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleOfflinePrepare(list: UserPlaceListSummary) {
    if (preparingOfflineId) return;
    if (offlineSnapshots[list.id]) {
      removeOfflineListSnapshot(list.id);
      setOfflineSnapshots(getOfflineListSnapshots());
      toast(t("lists.offline_removed_toast", { name: list.name }), { kind: "info" });
      return;
    }

    setPreparingOfflineId(list.id);
    try {
      const items = itemsByList[list.id] || (await getListItemsAction(list.id));
      setItemsByList((prev) => ({ ...prev, [list.id]: items }));
      saveOfflineListSnapshot(list, items);
      await precacheOfflineListRoutes(list.shareSlug);
      setOfflineSnapshots(getOfflineListSnapshots());
      toast(
        t("lists.offline_saved_toast", {
          name: list.name,
          count: String(items.length),
        }),
        { kind: "success" }
      );
    } catch {
      toast(t("lists.offline_error_toast"), { kind: "error" });
    } finally {
      setPreparingOfflineId(null);
    }
  }

  async function ensureEditorData(listId: string): Promise<ListEditorData | null> {
    if (editorDataByList[listId]) return editorDataByList[listId];
    setLoadingEditorId(listId);
    try {
      const data = await getListEditorDataAction(listId);
      if (data) {
        setEditorDataByList((prev) => ({ ...prev, [listId]: data }));
      }
      return data;
    } finally {
      setLoadingEditorId(null);
    }
  }

  async function handleSaveItemMeta(listId: string, item: ListPlaceItemDetail) {
    if (savingMeta) return;
    setSavingMeta(true);
    const res = await updateListItemMetaAction(listId, item.placeId, {
      dayLabel: metaDayDraft,
      note: metaNoteDraft,
    });
    setSavingMeta(false);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    setItemsByList((prev) => ({
      ...prev,
      [listId]: (prev[listId] || []).map((entry) =>
        entry.itemId === item.itemId
          ? {
              ...entry,
              dayLabel: res.dayLabel ?? null,
              note: res.note ?? null,
            }
          : entry
      ),
    }));
    setEditingMetaId(null);
    toast(t("lists.day_note_saved"), { kind: "success" });
  }

  useEffect(() => {
    if (isOpen) {
      loadLists();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const activeTableView = useMemo(() => {
    if (!tableListId) return null;
    const list = lists.find((l) => l.id === tableListId);
    const data = editorDataByList[tableListId];
    if (!list || !data) return null;

    const savedSet = new Set(list.placeIds);
    const q = tableSearch.trim().toLowerCase();

    const rows = data.candidates.filter((p) => {
      const isSaved = savedSet.has(p.id);
      if (tableStatus === "in" && !isSaved) return false;
      if (tableStatus === "out" && isSaved) return false;
      if (tableCity && resolveFilterCity(p.city, p.address, p.country) !== tableCity) return false;
      if (tableOccasion && !p.occasions.includes(tableOccasion)) return false;
      if (q) {
        const hay = `${p.name} ${p.city || ""} ${p.address || ""} ${p.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    let addCount = 0;
    let remCount = 0;
    for (const id of draftSelectedIds) {
      if (!savedSet.has(id)) addCount++;
    }
    for (const id of savedSet) {
      if (!draftSelectedIds.has(id)) remCount++;
    }

    return { list, data, rows, savedSet, addCount, remCount };
  }, [
    tableListId,
    lists,
    editorDataByList,
    tableSearch,
    tableCity,
    tableOccasion,
    tableStatus,
    draftSelectedIds,
  ]);

  const activeFilterPreviewCount = useMemo(() => {
    if (!filterListId) return 0;
    const data = editorDataByList[filterListId];
    if (!data || !hasActiveListFilters(draftCriteria)) return 0;
    return data.candidates.filter((p) =>
      matchesListFilterCriteria(
        {
          name: p.name,
          city: p.city,
          country: p.country,
          address: p.address,
          priceRange: p.priceRange,
          occasions: p.occasions,
          tags: p.tags,
        },
        draftCriteria
      )
    ).length;
  }, [filterListId, editorDataByList, draftCriteria]);

  if (!isOpen) return null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    const res = await createListAction({
      name: newName.trim(),
      description: newDesc.trim() || undefined,
      isPublic: newPublic,
    });
    setCreating(false);
    if (res?.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    setNewName("");
    setNewDesc("");
    toast(t("lists.created_toast"), { kind: "success" });
    await loadLists();
    if (res.list?.id) {
      setExpandedId(res.list.id);
      if (!res.list.isAuto) {
        await handleOpenTable({
          ...res.list,
          placesCount: 0,
          placeIds: [],
          canManage: true,
        });
      }
    }
  }

  async function handleToggleExpand(listId: string) {
    if (expandedId === listId) {
      setExpandedId(null);
      setTableListId(null);
      setFilterListId(null);
      return;
    }
    setExpandedId(listId);
    setTableListId(null);
    setFilterListId(null);
    setLoadingItemsId(listId);
    try {
      const items = await getListItemsAction(listId);
      setItemsByList((prev) => ({ ...prev, [listId]: items }));
      if (offlineSnapshots[listId]) {
        const listObj = lists.find((l) => l.id === listId);
        if (listObj) {
          saveOfflineListSnapshot(listObj, items);
          setOfflineSnapshots(getOfflineListSnapshots());
        }
      }
    } catch {
      const cached = offlineSnapshots[listId];
      if (cached) {
        setItemsByList((prev) => ({ ...prev, [listId]: cached.items }));
        setIsOfflineFallback(true);
      }
    } finally {
      setLoadingItemsId(null);
    }
  }

  async function handleTogglePublic(list: UserPlaceListSummary) {
    const res = await updateListAction(list.id, { isPublic: !list.isPublic });
    if (res?.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    const updated = res.list;
    if (updated) {
      setLists((prev) =>
        prev.map((l) =>
          l.id === list.id
            ? { ...l, isPublic: updated.isPublic, shareSlug: updated.shareSlug }
            : l
        )
      );
      toast(
        updated.isPublic ? t("lists.made_public_toast") : t("lists.made_private_toast"),
        { kind: "success" }
      );
    }
  }

  async function handleSaveEdit(listId: string) {
    if (!editName.trim()) return;
    const res = await updateListAction(listId, {
      name: editName.trim(),
      description: editDesc.trim() || null,
    });
    if (res?.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    setEditingId(null);
    toast(t("lists.updated_toast"), { kind: "success" });
    await loadLists();
  }

  function handleDelete(list: UserPlaceListSummary) {
    setListToDelete(list);
  }

  async function confirmDeleteList() {
    if (!listToDelete) return;
    const list = listToDelete;
    setListToDelete(null);
    const res = await deleteListAction(list.id);
    if (res?.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    setLists((prev) => prev.filter((l) => l.id !== list.id));
    if (expandedId === list.id) setExpandedId(null);
    toast(t("lists.deleted_toast", { name: list.name }), { kind: "success" });
  }

  async function handleRemovePlace(listId: string, placeId: string) {
    const res = await togglePlaceInListAction(listId, placeId);
    if (res?.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    setItemsByList((prev) => ({
      ...prev,
      [listId]: (prev[listId] || []).filter((item) => item.placeId !== placeId),
    }));
    setLists((prev) =>
      prev.map((l) => {
        if (l.id !== listId) return l;
        const nextIds = l.placeIds.filter((id) => id !== placeId);
        return { ...l, placeIds: nextIds, placesCount: nextIds.length };
      })
    );
  }

  async function handleMoveItem(listId: string, index: number, direction: -1 | 1) {
    const items = itemsByList[listId] || [];
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    setItemsByList((prev) => ({ ...prev, [listId]: next }));
    await reorderListItemsAction(
      listId,
      next.map((i) => i.placeId)
    );
  }

  function getGuideUrl(slug: string) {
    if (typeof window === "undefined") return `/guide/${slug}`;
    return `${window.location.origin}/guide/${slug}`;
  }

  async function handleCopyShareLink(list: UserPlaceListSummary) {
    if (!list.shareSlug) return;
    const ok = await copyText(getGuideUrl(list.shareSlug));
    if (ok) {
      setCopiedId(list.id);
      toast(t("lists.link_copied_toast"), { kind: "success" });
      setTimeout(() => setCopiedId(null), 2200);
    }
  }

  function handleShareWhatsApp(list: UserPlaceListSummary) {
    if (!list.shareSlug) return;
    const url = getGuideUrl(list.shareSlug);
    const text = `${list.name}\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  async function handleShareGeneric(list: UserPlaceListSummary) {
    if (!list.shareSlug) return;
    const url = getGuideUrl(list.shareSlug);
    const result = await shareOrCopy({
      title: list.name,
      text: list.name,
      url,
    });
    if (result === "copied") {
      toast(t("common.share_copied"), { kind: "success" });
    }
  }

  async function handleOpenTable(list: UserPlaceListSummary) {
    if (tableListId === list.id) {
      setTableListId(null);
      return;
    }
    setFilterListId(null);
    setTableListId(list.id);
    setTableSearch("");
    setTableCity("");
    setTableOccasion("");
    setTableStatus("all");
    setDraftSelectedIds(new Set(list.placeIds));
    await ensureEditorData(list.id);
  }

  async function handleSaveTable(list: UserPlaceListSummary) {
    if (savingTableId) return;
    setSavingTableId(list.id);
    const res = await syncListPlacesAction(list.id, Array.from(draftSelectedIds));
    setSavingTableId(null);
    if (res?.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    toast(
      t("lists.table_saved_toast", {
        add: String(res.addedCount ?? 0),
        rem: String(res.removedCount ?? 0),
      }),
      { kind: "success" }
    );
    setTableListId(null);
    const [freshItems] = await Promise.all([getListItemsAction(list.id), loadLists()]);
    setItemsByList((prev) => ({ ...prev, [list.id]: freshItems }));
  }

  async function handleOpenFilterEditor(list: UserPlaceListSummary) {
    if (filterListId === list.id) {
      setFilterListId(null);
      return;
    }
    setTableListId(null);
    setFilterListId(list.id);
    setDraftIsAuto(list.isAuto);
    setDraftCriteria(list.filterCriteria || {});
    await ensureEditorData(list.id);
  }

  function toggleCriteriaItem(
    key: "selectedCities" | "selectedCountries" | "selectedOccasions" | "selectedTags" | "selectedPrices",
    value: string
  ) {
    setDraftCriteria((prev) => {
      const current = prev[key] || [];
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      return { ...prev, [key]: next };
    });
  }

  async function handleSaveFilterConfig(list: UserPlaceListSummary) {
    if (draftIsAuto && !hasActiveListFilters(draftCriteria)) {
      toast(t("lists.filter_no_criteria_error"), { kind: "error" });
      return;
    }
    setSavingFilterId(list.id);
    const res = await updateListAction(list.id, {
      isAuto: draftIsAuto,
      filterCriteria: draftCriteria,
    });
    setSavingFilterId(null);
    if (res?.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    toast(t("lists.filters_saved_toast"), { kind: "success" });
    setFilterListId(null);
    const [freshItems] = await Promise.all([getListItemsAction(list.id), loadLists()]);
    setItemsByList((prev) => ({ ...prev, [list.id]: freshItems }));
  }

  async function handleOptimizeRoute(listId: string) {
    const current = itemsByList[listId] || [];
    if (current.length < 3) return;
    const reordered = optimizeStopsByProximity(current);
    setItemsByList((prev) => ({ ...prev, [listId]: reordered }));
    await reorderListItemsAction(
      listId,
      reordered.map((it) => it.placeId)
    );
    toast(t("lists.optimize_route_toast"), { kind: "success" });
  }

  async function ensureItemsLoaded(listId: string): Promise<ListPlaceItemDetail[]> {
    if (itemsByList[listId]) return itemsByList[listId];
    const loaded = await getListItemsAction(listId);
    setItemsByList((prev) => ({ ...prev, [listId]: loaded }));
    return loaded;
  }

  async function handleDuplicateList(list: UserPlaceListSummary) {
    if (duplicatingId) return;
    setDuplicatingId(list.id);
    try {
      const res = await duplicateListAction(list.id);
      if (res.error) {
        toast(res.error, { kind: "error" });
        return;
      }
      toast(t("lists.duplicated_toast"), { kind: "success" });
      await loadLists();
    } finally {
      setDuplicatingId(null);
    }
  }

  async function handleFilterOnMap(list: UserPlaceListSummary) {
    setBusyExportListId(list.id);
    try {
      const placeIds =
        !list.isAuto && list.placeIds.length > 0
          ? list.placeIds
          : (await ensureItemsLoaded(list.id)).map((it) => it.placeId);
      const payload = {
        id: list.id,
        name: list.name,
        icon: list.icon || "bookmark",
        placeIds,
      };
      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem("gastromap_pending_list_filter", JSON.stringify(payload));
        } catch {
          // Silencioso
        }
        window.dispatchEvent(new CustomEvent("gastromap:filter-list", { detail: payload }));
        onClose();
        if (window.location.pathname !== "/") {
          router.push("/");
        }
      }
    } finally {
      setBusyExportListId(null);
    }
  }

  async function handleDownloadStoryPng(list: UserPlaceListSummary, theme: StoryTheme) {
    if (typeof window === "undefined") return;
    setBusyExportListId(list.id);
    setStoryPickerListId(null);
    try {
      const listItems = await ensureItemsLoaded(list.id);
      if (listItems.length === 0) {
        toast(t("lists.no_places_in_list"), { kind: "info" });
        return;
      }
      const qrUrl =
        list.isPublic && list.shareSlug
          ? `${window.location.origin}/guide/${list.shareSlug}`
          : null;
      const { downloadListStoryPng } = await import("@/lib/share-card-image");
      await downloadListStoryPng({
        title: list.name,
        subtitle: list.description || null,
        author: null,
        stops: listItems.map((item) => ({
          name: item.name,
          city: item.city,
          priceRange: item.priceRange,
          note: item.note || item.notes || null,
          tag: item.tags?.[0] || null,
        })),
        qrUrl,
        theme,
        ctaLabel: qrUrl ? t("lists.story_cta_qr") : t("lists.story_cta_plain"),
        moreLabel: (extra) => t("lists.story_more_places", { count: extra }),
      });
      toast(t("lists.story_generated_toast"), { kind: "success" });
    } finally {
      setBusyExportListId(null);
    }
  }

  async function handleDownloadGastromap(list: UserPlaceListSummary) {
    if (typeof window === "undefined") return;
    setBusyExportListId(list.id);
    try {
      const listItems = await ensureItemsLoaded(list.id);
      if (listItems.length === 0) {
        toast(t("lists.no_places_in_list"), { kind: "info" });
        return;
      }
      downloadGastromapFile({
        title: list.name,
        description: list.description || null,
        updatedAt: list.updatedAt,
        places: listItems.map((item) => ({
          name: item.name,
          city: item.city,
          address: item.address,
          priceRange: item.priceRange,
          note: item.note || item.notes || null,
          dayLabel: item.dayLabel || null,
          latitude: item.latitude,
          longitude: item.longitude,
          googleMapsUrl: item.googleMapsUrl,
          occasions: item.occasions,
          tags: item.tags,
        })),
      });
      toast(t("lists.gastromap_downloaded_toast"), { kind: "success" });
    } finally {
      setBusyExportListId(null);
    }
  }

  async function handleCopyHashLink(
    list: UserPlaceListSummary,
    mode: "copy" | "whatsapp" | "share" = "copy"
  ) {
    if (typeof window === "undefined") return;
    setBusyExportListId(list.id);
    try {
      const listItems = await ensureItemsLoaded(list.id);
      if (listItems.length === 0) {
        toast(t("lists.no_places_in_list"), { kind: "info" });
        return;
      }
      const { url, tooLong } = buildGastromapViewUrl(
        {
          title: list.name,
          description: list.description || null,
          updatedAt: list.updatedAt,
          places: listItems.map((item) => ({
            name: item.name,
            city: item.city,
            address: item.address,
            priceRange: item.priceRange,
            note: item.note || item.notes || null,
            dayLabel: item.dayLabel || null,
            latitude: item.latitude,
            longitude: item.longitude,
            googleMapsUrl: item.googleMapsUrl,
            occasions: item.occasions,
            tags: item.tags,
          })),
        }
      );
      if (tooLong) {
        toast(t("lists.hash_link_too_long_toast"), { kind: "info" });
        return;
      }
      if (mode === "whatsapp") {
        const text = `${list.name}\n${url}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
        return;
      }
      if (mode === "share") {
        const result = await shareOrCopy({
          title: list.name,
          text: list.name,
          url,
        });
        if (result === "copied") {
          toast(t("common.share_copied"), { kind: "success" });
        }
        return;
      }
      await copyText(url);
      toast(t("lists.hash_link_copied_toast"), { kind: "success" });
    } finally {
      setBusyExportListId(null);
    }
  }

  async function handleDownloadPdf(list: UserPlaceListSummary) {
    if (typeof window === "undefined") return;
    setBusyExportListId(list.id);
    try {
      const listItems = await ensureItemsLoaded(list.id);
      if (listItems.length === 0) {
        toast(t("lists.no_places_in_list"), { kind: "info" });
        return;
      }
      const { generatePlacesPdf } = await import("@/lib/pdf");
      const pdfBytes = generatePlacesPdf(
        listItems.map((item) => ({
          name: item.name,
          city: item.city,
          address: item.address,
          latitude: item.latitude,
          longitude: item.longitude,
          googleMapsUrl: item.googleMapsUrl,
          priceRange: item.priceRange,
          dayLabel: item.dayLabel,
          stopNote: item.note,
          notes: item.notes,
          occasions: item.occasions,
          tags: item.tags,
        })),
        list.name
      );
      const copy = new Uint8Array(pdfBytes.byteLength);
      copy.set(pdfBytes);
      const blob = new Blob([copy.buffer], { type: "application/pdf" });
      const slugBase =
        list.name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "lista";
      await downloadBlob(blob, `${slugBase}-gastromap.pdf`);
      toast(t("lists.pdf_downloaded_toast"), { kind: "success" });
    } finally {
      setBusyExportListId(null);
    }
  }

  async function handleOpenTripCalendar(list: UserPlaceListSummary) {
    setBusyExportListId(list.id);
    try {
      const listItems = await ensureItemsLoaded(list.id);
      if (listItems.length === 0) {
        toast(t("lists.no_places_in_list"), { kind: "info" });
        return;
      }
      setTripCalendarTarget({ name: list.name, items: listItems });
    } finally {
      setBusyExportListId(null);
    }
  }

  return (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-sm gm-backdrop-in text-left"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 flex flex-col max-h-[94dvh] sm:max-h-[90dvh] overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />

        {/* Cabecera */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/60 dark:border-orange-900/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-xl leading-none">bookmarks</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-slate-100 tracking-tight truncate">
                  {t("lists.title")}
                </h3>
                <HelpTip text={t("help.tip_lists_modal")} align="left" position="bottom" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {t("lists.subtitle")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label={t("common.close")}
          >
            <span className="material-symbols-outlined text-lg leading-none">close</span>
          </button>
        </div>

        {/* Contenido scrollable */}
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Formulario nueva guía */}
          <form
            onSubmit={handleCreate}
            className="p-3.5 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t("lists.name_placeholder")}
                className="w-full px-3.5 py-2 rounded-xl text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40 font-semibold"
              />
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder={t("lists.desc_placeholder")}
                className="w-full px-3.5 py-2 rounded-xl text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40"
              />
            </div>
            <div
              className={`flex flex-wrap items-center gap-2 pt-0.5 ${
                canSharePublicLinks ? "justify-between" : "justify-start"
              }`}
            >
              {canSharePublicLinks && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newPublic}
                    onChange={(e) => setNewPublic(e.target.checked)}
                    className="rounded accent-orange-600 w-4 h-4"
                  />
                  <span>{t("lists.public_toggle_label")}</span>
                </label>
              )}

              <button
                type="submit"
                disabled={creating || newName.trim().length < 2}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-sm leading-none">add</span>
                <span>{creating ? t("common.loading") : t("lists.create_btn")}</span>
              </button>
            </div>
          </form>

          {/* Listado de guías */}
          {loading ? (
            <div className="space-y-2.5 py-2">
              <div className="h-20 rounded-2xl gm-shimmer" />
              <div className="h-20 rounded-2xl gm-shimmer" />
            </div>
          ) : lists.length === 0 ? (
            <div className="text-center py-10 px-4 border border-dashed border-slate-200 dark:border-slate-800 rounded-3xl bg-[#f8f9ff] dark:bg-slate-800/30">
              <span className="material-symbols-outlined text-4xl text-orange-500/60 block mb-2">
                auto_stories
              </span>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {t("lists.empty_title")}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
                {t("lists.empty_desc")}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {isOfflineFallback && (
                <div className="px-3.5 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
                  <span className="material-symbols-outlined text-base leading-none shrink-0">
                    flight
                  </span>
                  <span>{t("lists.offline_fallback_banner")}</span>
                </div>
              )}
              {lists.map((l) => {
                const isExpanded = expandedId === l.id;
                const isEditing = editingId === l.id;
                const items = itemsByList[l.id] || [];
                const isCopied = copiedId === l.id;
                const criteriaChips = l.isAuto ? summarizeListFilterCriteria(l.filterCriteria) : [];
                const isTableOpen = tableListId === l.id;
                const isFilterOpen = filterListId === l.id;
                const editorData = editorDataByList[l.id];

                return (
                  <div
                    key={l.id}
                    className="p-4 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-3"
                  >
                    {/* Cabecera de la lista */}
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          autoFocus
                          className="w-full px-3 py-2 rounded-xl text-base sm:text-xs bg-white dark:bg-slate-900 border border-orange-500 text-slate-900 dark:text-slate-100 font-bold focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder={t("lists.desc_placeholder")}
                          className="w-full px-3 py-2 rounded-xl text-base sm:text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            {t("common.cancel")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(l.id)}
                            className="px-4 py-1.5 rounded-full text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white cursor-pointer"
                          >
                            {t("common.save")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleExpand(l.id)}
                          className="flex items-start gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-orange-100/90 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-lg leading-none">
                              {l.isAuto ? "bolt" : l.isPublic ? "public" : "bookmark"}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 truncate">
                                {l.name}
                              </h4>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  l.isPublic
                                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                                    : "bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                                }`}
                              >
                                {l.isPublic ? t("lists.public_badge") : t("lists.private_badge")}
                              </span>
                              {l.isAuto && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                  <span className="material-symbols-outlined text-[11px] leading-none">
                                    bolt
                                  </span>
                                  <span>{t("lists.auto_badge")}</span>
                                </span>
                              )}
                              {offlineSnapshots[l.id] && (
                                <span
                                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold"
                                  title={t("lists.offline_ready_tooltip")}
                                >
                                  <span
                                    className="material-symbols-outlined leading-none"
                                    style={{ fontSize: "11px" }}
                                  >
                                    offline_pin
                                  </span>
                                  <span>{t("lists.offline_badge")}</span>
                                </span>
                              )}
                              <span className="text-[11px] font-semibold text-slate-400">
                                · {t("lists.places_count", { count: String(l.placesCount) })}
                              </span>
                            </div>
                            {l.description && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                                {l.description}
                              </p>
                            )}
                            {criteriaChips.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {criteriaChips.map((chip) => (
                                  <span
                                    key={chip}
                                    className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-indigo-200/70 dark:border-indigo-800/60 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300"
                                  >
                                    {chip}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0 relative">
                          {/* Botón principal obvio para abrir / añadir sitios */}
                          {l.canManage && !l.isAuto && l.placesCount === 0 && !isExpanded ? (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuListId(null);
                                setExpandedId(l.id);
                                void handleOpenTable(l);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold transition cursor-pointer whitespace-nowrap active:scale-95"
                            >
                              <span className="material-symbols-outlined text-sm leading-none">add</span>
                              <span>{t("lists.add_places_cta")}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuListId(null);
                                void handleToggleExpand(l.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white dark:bg-slate-900 hover:bg-orange-50 dark:hover:bg-orange-950/40 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                            >
                              <span className="hidden sm:inline">{t("lists.manage_places_btn")}</span>
                              <span className="material-symbols-outlined text-base leading-none text-slate-500">
                                {isExpanded ? "expand_less" : "expand_more"}
                              </span>
                            </button>
                          )}

                          {/* Menú ⋯ compacto para acciones secundarias */}
                          <button
                            type="button"
                            onClick={(e) => {
                              if (openMenuListId === l.id) {
                                setOpenMenuListId(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              const spaceBelow = window.innerHeight - rect.bottom;
                              const right = Math.max(12, window.innerWidth - rect.right);
                              if (spaceBelow < 280 && rect.top > 280) {
                                setListMenuPos({ bottom: window.innerHeight - rect.top + 6, right });
                              } else {
                                setListMenuPos({ top: rect.bottom + 6, right });
                              }
                              setOpenMenuListId(l.id);
                            }}
                            aria-label={t("lists.more_actions_aria")}
                            title={t("lists.more_actions_aria")}
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-900 transition cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-lg leading-none">
                              more_horiz
                            </span>
                          </button>

                          {openMenuListId === l.id && typeof document !== "undefined" &&
                            createPortal(
                              <DraggableSheet
                                onClose={() => setOpenMenuListId(null)}
                                backdropClassName="fixed inset-0 z-[1340] bg-slate-950/55 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-none gm-backdrop-in"
                                panelStyle={
                                  window.innerWidth >= 640 && listMenuPos
                                    ? {
                                        top: listMenuPos.top,
                                        bottom: listMenuPos.bottom,
                                        right: listMenuPos.right,
                                      }
                                    : undefined
                                }
                                panelClassName="fixed inset-x-0 bottom-0 max-h-[82dvh] rounded-t-3xl pb-[calc(1rem+env(safe-area-inset-bottom,0px))] gm-slide-up overflow-y-auto z-[1350] bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 shadow-2xl p-2.5 pt-1 space-y-0.5 sm:inset-x-auto sm:bottom-auto sm:w-56 sm:max-h-[75dvh] sm:rounded-2xl sm:border sm:p-1.5 sm:pb-1.5 sm:gm-popover-in"
                              >
                                  <div className="sm:hidden px-2.5 pb-2 mb-1 border-b border-slate-100 dark:border-slate-800 text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                                    {l.name}
                                  </div>
                              {l.placesCount > 0 && (
                                <>
                                  <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                                    {t("lists.export_toggle_btn")}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuListId(null);
                                      handleFilterOnMap(l);
                                    }}
                                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                                  >
                                    <span className="material-symbols-outlined text-base leading-none text-orange-600">
                                      map
                                    </span>
                                    <span>{t("lists.filter_on_map_btn")}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyExportListId === l.id}
                                    onClick={() => {
                                      setOpenMenuListId(null);
                                      void handleDownloadPdf(l);
                                    }}
                                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left disabled:opacity-40"
                                  >
                                    <span className="material-symbols-outlined text-base leading-none text-rose-500">
                                      picture_as_pdf
                                    </span>
                                    <span>{t("lists.download_pdf_btn")}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyExportListId === l.id}
                                    onClick={() => {
                                      setOpenMenuListId(null);
                                      void handleOpenTripCalendar(l);
                                    }}
                                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left disabled:opacity-40"
                                  >
                                    <span className="material-symbols-outlined text-base leading-none text-indigo-500">
                                      date_range
                                    </span>
                                    <span>{t("lists.export_trip_ics_btn")}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyExportListId === l.id}
                                    onClick={() => {
                                      setOpenMenuListId(null);
                                      void handleDownloadGastromap(l);
                                    }}
                                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left disabled:opacity-40"
                                  >
                                    <span className="material-symbols-outlined text-base leading-none text-slate-500">
                                      data_object
                                    </span>
                                    <span>{t("lists.export_gastromap_btn")}</span>
                                  </button>
                                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                                </>
                              )}
                              <button
                                type="button"
                                disabled={preparingOfflineId === l.id}
                                onClick={() => {
                                  setOpenMenuListId(null);
                                  void handleToggleOfflinePrepare(l);
                                }}
                                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left disabled:opacity-40"
                              >
                                <span
                                  className={`material-symbols-outlined text-base leading-none ${
                                    offlineSnapshots[l.id] ? "text-emerald-600" : "text-slate-400"
                                  }`}
                                >
                                  {offlineSnapshots[l.id] ? "offline_pin" : "download_for_offline"}
                                </span>
                                <span>
                                  {offlineSnapshots[l.id]
                                    ? t("lists.offline_remove_btn")
                                    : t("lists.offline_prepare_btn")}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={duplicatingId === l.id}
                                onClick={() => {
                                  setOpenMenuListId(null);
                                  void handleDuplicateList(l);
                                }}
                                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left disabled:opacity-40"
                              >
                                <span className="material-symbols-outlined text-base leading-none text-indigo-500">
                                  library_add
                                </span>
                                <span>{t("lists.duplicate_btn")}</span>
                              </button>
                              {l.canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuListId(null);
                                      setEditingId(l.id);
                                      setEditName(l.name);
                                      setEditDesc(l.description || "");
                                    }}
                                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                                  >
                                    <span className="material-symbols-outlined text-base leading-none text-orange-600">
                                      edit
                                    </span>
                                    <span>{t("lists.edit_details_btn")}</span>
                                  </button>
                                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuListId(null);
                                      void handleDelete(l);
                                    }}
                                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer text-left"
                                  >
                                    <span className="material-symbols-outlined text-base leading-none">
                                      delete
                                    </span>
                                    <span>{t("common.delete")}</span>
                                  </button>
                                </>
                              )}
                              </DraggableSheet>,
                              document.body
                            )}
                        </div>
                      </div>
                    )}

                    {/* Barra de acciones públicas / enlace + Compartir */}
                    {(canSharePublicLinks || l.placesCount > 0) && (
                    <div className="space-y-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/50">
                      <div
                        className={`flex flex-wrap items-center gap-2 ${
                          canSharePublicLinks ? "justify-between" : "justify-start"
                        }`}
                      >
                        {canSharePublicLinks && (
                          <button
                            type="button"
                            onClick={() => handleTogglePublic(l)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-orange-600 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base leading-none">
                              {l.isPublic ? "lock" : "public"}
                            </span>
                            <span>
                              {l.isPublic ? t("lists.disable_public_link") : t("lists.enable_public_link")}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            const willOpen = openExportListId !== l.id;
                            setOpenExportListId(willOpen ? l.id : null);
                            if (willOpen && !canSharePublicLinks && l.placesCount > 0) {
                              void ensureItemsLoaded(l.id).then((listItems) => {
                                if (listItems.length === 0) return;
                                const { tooLong } = buildGastromapViewUrl({
                                  title: l.name,
                                  description: l.description || null,
                                  updatedAt: l.updatedAt,
                                  places: listItems.map((item) => ({
                                    name: item.name,
                                    city: item.city,
                                    address: item.address,
                                    priceRange: item.priceRange,
                                    note: item.note || item.notes || null,
                                    dayLabel: item.dayLabel || null,
                                    latitude: item.latitude,
                                    longitude: item.longitude,
                                    googleMapsUrl: item.googleMapsUrl,
                                    occasions: item.occasions,
                                    tags: item.tags,
                                  })),
                                });
                                setTooLongListIds((prev) =>
                                  prev[l.id] === tooLong ? prev : { ...prev, [l.id]: tooLong }
                                );
                              });
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                            openExportListId === l.id
                              ? "bg-orange-600 text-white"
                              : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-orange-400"
                          }`}
                        >
                          <span className="material-symbols-outlined text-sm leading-none">
                            share
                          </span>
                          <span>{t("lists.share_toggle_btn")}</span>
                          <span className="material-symbols-outlined text-sm leading-none">
                            {openExportListId === l.id ? "expand_less" : "expand_more"}
                          </span>
                        </button>
                      </div>

                      {openExportListId === l.id && (
                        <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-2xl bg-white/85 dark:bg-slate-900/75 border border-slate-200/70 dark:border-slate-700/70">
                          {canSharePublicLinks && l.isPublic && l.shareSlug && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopyShareLink(l)}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                  isCopied
                                    ? "bg-emerald-600 text-white"
                                    : "bg-orange-600 hover:bg-orange-700 text-white"
                                }`}
                              >
                                <span className="material-symbols-outlined text-sm leading-none">
                                  {isCopied ? "check" : "content_copy"}
                                </span>
                                <span>{isCopied ? t("common.copied") : t("lists.copy_link")}</span>
                              </button>
                              <a
                                href={`/guide/${l.shareSlug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-orange-400 text-[11px] font-bold transition"
                              >
                                <span className="material-symbols-outlined text-sm leading-none">
                                  open_in_new
                                </span>
                                <span>{t("lists.open_guide")}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleShareWhatsApp(l)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100 text-[11px] font-bold transition cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-sm leading-none">
                                  chat
                                </span>
                                <span>WhatsApp</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleShareGeneric(l)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-orange-400 text-[11px] font-bold transition cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-sm leading-none">
                                  share
                                </span>
                                <span>{t("common.share")}</span>
                              </button>
                            </>
                          )}
                          {l.placesCount > 0 && (
                            <>
                              <button
                                type="button"
                                disabled={busyExportListId === l.id}
                                onClick={() =>
                                  setStoryPickerListId((prev) => (prev === l.id ? null : l.id))
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-fuchsia-50 dark:bg-fuchsia-950/40 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-200 dark:border-fuchsia-800/60 hover:bg-fuchsia-100 text-[11px] font-bold transition cursor-pointer disabled:opacity-40"
                              >
                                <span className="material-symbols-outlined text-sm leading-none">
                                  smartphone
                                </span>
                                <span>{t("lists.story_btn")}</span>
                              </button>
                              {!canSharePublicLinks && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyExportListId === l.id || Boolean(tooLongListIds[l.id])}
                                    onClick={() => void handleCopyHashLink(l, "whatsapp")}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100 text-[11px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <span className="material-symbols-outlined text-sm leading-none">
                                      chat
                                    </span>
                                    <span>WhatsApp</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyExportListId === l.id || Boolean(tooLongListIds[l.id])}
                                    onClick={() => void handleCopyHashLink(l, "share")}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-orange-400 text-[11px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <span className="material-symbols-outlined text-sm leading-none">
                                      share
                                    </span>
                                    <span>{t("common.share")}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyExportListId === l.id || Boolean(tooLongListIds[l.id])}
                                    onClick={() => void handleCopyHashLink(l, "copy")}
                                    title={t("lists.copy_hash_link_help")}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400 text-[11px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <span className="material-symbols-outlined text-sm leading-none">
                                      link
                                    </span>
                                    <span>{t("lists.copy_hash_link_btn")}</span>
                                  </button>
                                </>
                              )}
                            </>
                          )}
                          {!canSharePublicLinks && l.placesCount > 0 && (
                            <p
                              className={`w-full pt-2 mt-1 text-[11px] leading-snug rounded-xl px-2.5 py-2 border ${
                                tooLongListIds[l.id]
                                  ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200/90 dark:border-amber-800/70 text-amber-900 dark:text-amber-200"
                                  : "bg-transparent border-transparent border-t-slate-100 dark:border-t-slate-800 rounded-none px-0 pb-0 text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              <span className="material-symbols-outlined text-[13px] align-middle mr-1 text-orange-600 dark:text-orange-400 leading-none">
                                {tooLongListIds[l.id] ? "warning" : "info"}
                              </span>
                              <span>
                                {t(
                                  tooLongListIds[l.id]
                                    ? "lists.local_share_too_long_prefix"
                                    : "lists.local_share_large_prefix"
                                )}
                              </span>{" "}
                              <button
                                type="button"
                                disabled={busyExportListId === l.id}
                                onClick={() => void handleDownloadGastromap(l)}
                                className="font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer disabled:opacity-40"
                              >
                                {t("lists.local_share_export_cta")}
                              </button>
                              <span>{t("lists.local_share_large_suffix")}</span>{" "}
                              <a
                                href={`${SITE_URL}/view.html`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-bold text-orange-600 dark:text-orange-400 hover:underline whitespace-nowrap"
                              >
                                {t("lists.local_share_viewer_link")} →
                              </a>
                            </p>
                          )}
                          {storyPickerListId === l.id && (
                            <div className="w-full flex flex-wrap gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                              {(
                                [
                                  {
                                    id: "warm",
                                    label: t("lists.story_theme_warm"),
                                    cls: "bg-gradient-to-r from-orange-600 to-amber-700 text-white",
                                  },
                                  {
                                    id: "dark",
                                    label: t("lists.story_theme_dark"),
                                    cls: "bg-slate-900 text-white",
                                  },
                                  {
                                    id: "light",
                                    label: t("lists.story_theme_light"),
                                    cls: "bg-amber-50 text-slate-900 border border-amber-200",
                                  },
                                ] as const
                              ).map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  disabled={busyExportListId === l.id}
                                  onClick={() => void handleDownloadStoryPng(l, opt.id)}
                                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold shadow-xs hover:opacity-90 transition cursor-pointer ${opt.cls}`}
                                >
                                  <span className="material-symbols-outlined text-xs leading-none">
                                    download
                                  </span>
                                  <span>{opt.label}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    )}

                    {/* Paradas y herramientas avanzadas desplegadas */}
                    {isExpanded && (
                      <div className="pt-2 space-y-2.5">
                        {(() => {
                          const fullRouteUrl = buildGoogleMapsRouteUrl(items);
                          if (!fullRouteUrl) return null;
                          const daySegments: Array<{ dayLabel: string; url: string }> = [];
                          const seenDays = new Set<string>();
                          for (const it of items) {
                            const lbl = (it.dayLabel || "").trim();
                            if (!lbl || seenDays.has(lbl)) continue;
                            seenDays.add(lbl);
                            const dayItems = items.filter(
                              (entry) => (entry.dayLabel || "").trim() === lbl
                            );
                            const dayUrl = buildGoogleMapsRouteUrl(dayItems);
                            if (dayUrl) {
                              daySegments.push({ dayLabel: lbl, url: dayUrl });
                            }
                          }
                          return (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <a
                                href={fullRouteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-800/60 hover:bg-orange-100"
                              >
                                <span className="material-symbols-outlined text-sm leading-none">
                                  directions
                                </span>
                                <span>{t("lists.open_maps_route")}</span>
                              </a>
                              {daySegments.map((seg) => (
                                <a
                                  key={seg.dayLabel}
                                  href={seg.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={t("lists.open_day_route_tooltip", {
                                    day: seg.dayLabel,
                                  })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 hover:bg-indigo-100"
                                >
                                  <span>🗺️</span>
                                  <span>{t("lists.day_route_chip", { day: seg.dayLabel })}</span>
                                </a>
                              ))}
                            </div>
                          );
                        })()}
                        {l.canManage && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {!l.isAuto && (
                                <>
                                  {aiEnabled && items.length >= 2 && (
                                    <div className="inline-flex items-center rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/60 overflow-hidden shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => setAiPlanDays((d) => (d === 2 ? 3 : 2))}
                                        className="px-2 py-1.5 text-[10.5px] font-extrabold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition cursor-pointer border-r border-indigo-200/70 dark:border-indigo-800/60"
                                        title={t("lists.ai_plan_days_label", { days: aiPlanDays })}
                                      >
                                        {aiPlanDays}d
                                      </button>
                                      <button
                                        type="button"
                                        disabled={aiPlanningListId === l.id}
                                        onClick={() => handlePlanListWithAi(l.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 disabled:opacity-60 transition cursor-pointer"
                                      >
                                        <span
                                          className={`material-symbols-outlined text-[14px] leading-none ${
                                            aiPlanningListId === l.id ? "animate-spin" : ""
                                          }`}
                                        >
                                          {aiPlanningListId === l.id
                                            ? "progress_activity"
                                            : "auto_awesome"}
                                        </span>
                                        <span>{t("lists.ai_plan_btn")}</span>
                                      </button>
                                    </div>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenTable(l)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                      isTableOpen
                                        ? "bg-orange-600 text-white"
                                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-orange-400"
                                    }`}
                                  >
                                    <span className="material-symbols-outlined text-sm leading-none">
                                      table_chart
                                    </span>
                                    <span>{t("lists.table_manage_btn")}</span>
                                  </button>
                                  {items.filter((it) => it.latitude != null && it.longitude != null).length >= 3 && (
                                    <button
                                      type="button"
                                      onClick={() => handleOptimizeRoute(l.id)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 hover:bg-emerald-100"
                                    >
                                      <span className="material-symbols-outlined text-sm leading-none">
                                        route
                                      </span>
                                      <span>{t("lists.optimize_route_btn")}</span>
                                    </button>
                                  )}
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenFilterEditor(l)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                                  isFilterOpen
                                    ? "bg-indigo-600 text-white"
                                    : "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 hover:bg-indigo-100"
                                }`}
                              >
                                <span className="material-symbols-outlined text-sm leading-none">
                                  tune
                                </span>
                                <span>{t("lists.edit_filters_btn")}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* PANEL 1: Editor de filtros de autolista */}
                        {isFilterOpen && (
                          <ListFilterEditorPanel
                            loading={loadingEditorId === l.id}
                            saving={savingFilterId === l.id}
                            editorData={editorData}
                            draftIsAuto={draftIsAuto}
                            draftCriteria={draftCriteria}
                            activeFilterPreviewCount={activeFilterPreviewCount}
                            onIsAutoChange={setDraftIsAuto}
                            onCriteriaChange={setDraftCriteria}
                            onToggleCriteriaItem={toggleCriteriaItem}
                            onCancel={() => setFilterListId(null)}
                            onSave={() => handleSaveFilterConfig(l)}
                          />
                        )}

                        {/* PANEL 2: Tabla de administración masiva (añadir/quitar varios a la vez) */}
                        {isTableOpen && (
                          <ListBulkPlacesTable
                            loading={loadingEditorId === l.id}
                            saving={savingTableId === l.id}
                            tableView={activeTableView}
                            tableSearch={tableSearch}
                            tableCity={tableCity}
                            tableOccasion={tableOccasion}
                            tableStatus={tableStatus}
                            draftSelectedIds={draftSelectedIds}
                            onSearchChange={setTableSearch}
                            onCityChange={setTableCity}
                            onOccasionChange={setTableOccasion}
                            onStatusChange={setTableStatus}
                            onDraftSelectedIdsChange={setDraftSelectedIds}
                            onCancel={() => setTableListId(null)}
                            onSave={() => handleSaveTable(l)}
                          />
                        )}

                        {/* Paradas actuales de la lista */}
                        {loadingItemsId === l.id ? (
                          <div className="h-12 rounded-xl gm-shimmer" />
                        ) : items.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-orange-200 dark:border-orange-900/50 bg-orange-50/40 dark:bg-orange-950/20 p-4 text-center space-y-2.5">
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {l.isAuto ? t("lists.auto_empty_hint") : t("lists.no_places_in_list")}
                            </p>
                            {l.canManage && !isTableOpen && !isFilterOpen && (
                              <button
                                type="button"
                                onClick={() =>
                                  l.isAuto ? void handleOpenFilterEditor(l) : void handleOpenTable(l)
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-sm leading-none">
                                  {l.isAuto ? "tune" : "add"}
                                </span>
                                <span>
                                  {l.isAuto ? t("lists.edit_filters_btn") : t("lists.add_places_cta")}
                                </span>
                              </button>
                            )}
                          </div>
                        ) : (
                          items.map((item, idx) => (
                            <div
                              key={item.itemId}
                              className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/80 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span className="w-6 h-6 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 text-[11px] font-black flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                        {item.name}
                                      </span>
                                      {item.dayLabel && (
                                        <span className="px-1.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold shrink-0">
                                          🗓️ {item.dayLabel}
                                        </span>
                                      )}
                                    </div>
                                    {item.city && (
                                      <div className="text-[10px] text-slate-400 truncate">
                                        {item.city}
                                      </div>
                                    )}
                                    {item.note && (
                                      <div className="text-[11px] text-slate-600 dark:text-slate-300 italic truncate mt-0.5">
                                        «{item.note}»
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {!l.isAuto && (
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    {l.canManage && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (editingMetaId === item.itemId) {
                                            setEditingMetaId(null);
                                          } else {
                                            setEditingMetaId(item.itemId);
                                            setMetaDayDraft(item.dayLabel || "");
                                            setMetaNoteDraft(item.note || "");
                                          }
                                        }}
                                        className={`p-1.5 rounded-lg cursor-pointer ${
                                          editingMetaId === item.itemId || item.dayLabel || item.note
                                            ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50"
                                            : "text-slate-400 hover:text-indigo-600"
                                        }`}
                                        title={t("lists.edit_day_note_tooltip")}
                                      >
                                        <span className="material-symbols-outlined text-sm leading-none">
                                          calendar_month
                                        </span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleMoveItem(l.id, idx, -1)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 cursor-pointer"
                                      aria-label="Subir"
                                    >
                                      <span className="material-symbols-outlined text-sm leading-none">
                                        arrow_upward
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === items.length - 1}
                                      onClick={() => handleMoveItem(l.id, idx, 1)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 cursor-pointer"
                                      aria-label="Bajar"
                                    >
                                      <span className="material-symbols-outlined text-sm leading-none">
                                        arrow_downward
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemovePlace(l.id, item.placeId)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                                      title={t("lists.remove_place")}
                                    >
                                      <span className="material-symbols-outlined text-sm leading-none">
                                        close
                                      </span>
                                    </button>
                                  </div>
                                )}
                              </div>

                              {editingMetaId === item.itemId && (() => {
                                const usedDays = Array.from(
                                  new Set(
                                    items
                                      .map((it) => it.dayLabel?.trim())
                                      .filter((d): d is string => Boolean(d))
                                  )
                                );
                                return (
                                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                      <div className="relative flex items-center">
                                        <input
                                          type="text"
                                          list={`list-days-${l.id}`}
                                          value={metaDayDraft}
                                          onChange={(e) => setMetaDayDraft(e.target.value)}
                                          maxLength={60}
                                          placeholder={t("lists.day_label_placeholder")}
                                          className="w-full px-2.5 py-1.5 pr-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f8f9ff] dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                        />
                                        {metaDayDraft && (
                                          <button
                                            type="button"
                                            onClick={() => setMetaDayDraft("")}
                                            className="absolute right-2 text-[11px] font-bold text-slate-400 hover:text-rose-600 cursor-pointer"
                                            aria-label={t("places.clear_filter")}
                                            title={t("places.clear_filter")}
                                          >
                                            ✕
                                          </button>
                                        )}
                                        {usedDays.length > 0 && (
                                          <datalist id={`list-days-${l.id}`}>
                                            {usedDays.map((d) => (
                                              <option key={d} value={d} />
                                            ))}
                                          </datalist>
                                        )}
                                      </div>
                                    <input
                                      type="text"
                                      value={metaNoteDraft}
                                      onChange={(e) => setMetaNoteDraft(e.target.value)}
                                      maxLength={400}
                                      placeholder={t("lists.stop_note_placeholder")}
                                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f8f9ff] dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                  </div>
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setEditingMetaId(null)}
                                      className="px-2.5 py-1 rounded-full text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                    >
                                      {t("common.cancel")}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingMeta}
                                      onClick={() => handleSaveItemMeta(l.id, item)}
                                      className="px-3 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
                                    >
                                      {savingMeta ? t("common.loading") : t("common.save")}
                                    </button>
                                  </div>
                                </div>
                                );
                              })()}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>

      {tripCalendarTarget && (
        <ExportTripCalendarModal
          isOpen={Boolean(tripCalendarTarget)}
          onClose={() => setTripCalendarTarget(null)}
          tripName={tripCalendarTarget.name}
          items={tripCalendarTarget.items}
        />
      )}
      <ConfirmDialog
        isOpen={Boolean(listToDelete)}
        title={t("common.delete")}
        message={listToDelete ? t("lists.delete_confirm", { name: listToDelete.name }) : ""}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => void confirmDeleteList()}
        onCancel={() => setListToDelete(null)}
      />
    </div>
  );
}
