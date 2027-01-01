"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { normalizeSearchText } from "@/lib/search";
import {
  createOccasionAction,
  renameOccasionAction,
  mergeOccasionsAction,
  deleteOccasionAction,
  deleteMultipleOccasionsAction,
  deleteEmptyOccasionsAction,
  renameTagAction,
  mergeTagsAction,
  mergeTagsBatchAction,
  deleteTagAction,
  deleteMultipleTagsAction,
  deleteEmptyTagsAction,
  updateTagSynonymsAction,
} from "@/lib/actions/taxonomy";
import type { Occasion } from "@/db/schema";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { TaxonomyActionModals } from "./taxonomy/TaxonomyActionModals";
import {
  OccasionIcon,
  OccasionIconPicker,
  formatOccasionOptionLabel,
} from "@/components/ui/OccasionIcon";
import { findSimilarTagClusters, type SimilarTagCluster } from "@/lib/taxonomy-merge";
import {
  getAiStatusAction,
  suggestTagMergesWithAiAction,
  suggestTagSynonymsWithAiAction,
} from "@/lib/actions/ai";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";

interface TaxonomyManagerProps {
  initialOccasions: Array<Occasion & { placesCount: number }>;
  initialTags: Array<{ id: string; name: string; placesCount: number; synonyms?: string[] }>;
  section?: "occasions" | "tags";
  defaultOpen?: boolean;
  explicitGroupId?: string | null;
  onChanged?: () => void;
}

export function TaxonomyManager({
  initialOccasions,
  initialTags,
  section,
  defaultOpen = false,
  explicitGroupId,
  onChanged,
}: TaxonomyManagerProps) {
  const { t, locale } = useT();
  const { toast } = useToast();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"occasions" | "tags">(section || "occasions");
  const storageKey = `gm_tax_open_${explicitGroupId || "global"}_${section || "all"}`;
  const [isOpen, setIsOpen] = useState(() => {
    if (typeof window === "undefined") return defaultOpen;
    try {
      const saved = window.sessionStorage.getItem(storageKey);
      if (saved === "1") return true;
      if (saved === "0") return false;
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
    return defaultOpen;
  });

  function toggleOpen() {
    setIsOpen((prev) => {
      const next = !prev;
      try {
        window.sessionStorage.setItem(storageKey, next ? "1" : "0");
      } catch {
        // Ignorar
      }
      return next;
    });
  }
  const currentTab = section ?? activeTab;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Lista local para reactividad inmediata
  const [occasionsList, setOccasionsList] = useState(initialOccasions);
  const [tagsList, setTagsList] = useState<
    Array<{ id: string; name: string; placesCount: number; synonyms?: string[] }>
  >(initialTags);
  const [editingSynonymsTagId, setEditingSynonymsTagId] = useState<string | null>(null);
  const [synonymsDraft, setSynonymsDraft] = useState("");
  const [savingSynonyms, setSavingSynonyms] = useState(false);
  const [suggestingSynonyms, setSuggestingSynonyms] = useState(false);

  async function handleSuggestSynonymsWithAi(tagName: string) {
    if (!aiEnabled || suggestingSynonyms) return;
    setSuggestingSynonyms(true);
    try {
      const existing = synonymsDraft
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await suggestTagSynonymsWithAiAction({
        tagName,
        existing,
        locale: locale === "en" ? "en" : "es",
      });
      if (res.error) {
        toast(res.error, { kind: "error" });
        return;
      }
      const added = res.synonyms || [];
      if (added.length > 0) {
        const merged = Array.from(new Set([...existing, ...added]));
        setSynonymsDraft(merged.join(", "));
      }
    } catch {
      toast(t("admin_taxonomy.ai_detect_tags_error"), { kind: "error" });
    } finally {
      setSuggestingSynonyms(false);
    }
  }

  async function handleSaveSynonyms(tagId: string, tagName: string) {
    if (savingSynonyms) return;
    setSavingSynonyms(true);
    const list = synonymsDraft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await updateTagSynonymsAction(tagId, list, explicitGroupId);
    setSavingSynonyms(false);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    const saved = res.synonyms || list;
    setTagsList((prev) =>
      prev.map((tg) => (tg.id === tagId ? { ...tg, synonyms: saved } : tg))
    );
    setEditingSynonymsTagId(null);
    setSynonymsDraft("");
    toast(t("admin_taxonomy.synonyms_saved", { tag: tagName }), { kind: "success" });
    onChanged?.();
  }

  useEffect(() => {
    setOccasionsList(initialOccasions);
  }, [initialOccasions]);

  useEffect(() => {
    setTagsList(initialTags);
  }, [initialTags]);

  // Filtros de búsqueda, ordenación y paginación en el panel admin
  const [occasionSearch, setOccasionSearch] = useState("");
  const [tagSearch, setTagSearch] = useState("");
  const [occSortField, setOccSortField] = useState<"name" | "count">("name");
  const [occSortDir, setOccSortDir] = useState<"asc" | "desc">("asc");
  const [tagSortField, setTagSortField] = useState<"name" | "count">("name");
  const [tagSortDir, setTagSortDir] = useState<"asc" | "desc">("asc");
  const [occPage, setOccPage] = useState(1);
  const [occPageSize, setOccPageSize] = useState(10);
  const [tagPage, setTagPage] = useState(1);
  const [tagPageSize, setTagPageSize] = useState(15);

  function toggleOccSort(field: "name" | "count") {
    if (occSortField === field) {
      setOccSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setOccSortField(field);
      setOccSortDir(field === "count" ? "desc" : "asc");
    }
    setOccPage(1);
  }

  function toggleTagSort(field: "name" | "count") {
    if (tagSortField === field) {
      setTagSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setTagSortField(field);
      setTagSortDir(field === "count" ? "desc" : "asc");
    }
    setTagPage(1);
  }

  // Selección múltiple
  const [selectedOccasionIds, setSelectedOccasionIds] = useState<Set<string>>(new Set());
  const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(new Set());

  // Estados para creación de nueva ocasión
  const [newOccasionName, setNewOccasionName] = useState("");
  const [newOccasionIcon, setNewOccasionIcon] = useState("🍽️");

  // Estado para modal de reasignación / eliminación individual
  const [itemToDelete, setItemToDelete] = useState<{
    type: "occasion" | "tag";
    id: string;
    name: string;
    count: number;
  } | null>(null);
  const [deleteMode, setDeleteMode] = useState<"reassign" | "detach">("reassign");
  const [replacementTarget, setReplacementTarget] = useState<string>("");

  // Estado para modal de combinación (fusión)
  const [itemToMerge, setItemToMerge] = useState<{
    type: "occasion" | "tag";
    id: string;
    name: string;
  } | null>(null);
  const [mergeTarget, setMergeTarget] = useState<string>("");

  // Estado para edición en línea (renombrar)
  const [editingItem, setEditingItem] = useState<{
    type: "occasion" | "tag";
    id: string;
    name: string;
    icon?: string;
  } | null>(null);

  // Modal para confirmación de eliminación de elementos vacíos
  const [emptyConfirmModal, setEmptyConfirmModal] = useState<{
    type: "occasions" | "tags";
    items: Array<{ id: string; name: string; icon?: string }>;
  } | null>(null);

  // Modal para confirmación de eliminación múltiple por selección
  const [bulkDeleteModal, setBulkDeleteModal] = useState<{
    type: "occasions" | "tags";
    ids: string[];
    items: Array<{ id: string; name: string; icon?: string; count: number }>;
  } | null>(null);

  // Listas ordenadas alfabéticamente para selectores de fusión y reasignación
  const alphabeticalOccasions = useMemo(() => {
    return [...occasionsList].sort((a, b) =>
      a.name.localeCompare(b.name, "es", { sensitivity: "base" })
    );
  }, [occasionsList]);

  const alphabeticalTags = useMemo(() => {
    return [...tagsList].sort((a, b) =>
      a.name.localeCompare(b.name, "es", { sensitivity: "base" })
    );
  }, [tagsList]);

  // Lista filtrada y ordenada de ocasiones
  const filteredOccasions = useMemo(() => {
    const q = normalizeSearchText(occasionSearch);
    const base = !q
      ? [...occasionsList]
      : occasionsList.filter(
          (occ) =>
            normalizeSearchText(occ.name).includes(q) || normalizeSearchText(occ.id).includes(q)
        );
    const dir = occSortDir === "asc" ? 1 : -1;
    return base.sort((a, b) => {
      if (occSortField === "count") {
        const diff = (a.placesCount - b.placesCount) * dir;
        if (diff !== 0) return diff;
      }
      return a.name.localeCompare(b.name, "es", { sensitivity: "base" }) * dir;
    });
  }, [occasionsList, occasionSearch, occSortField, occSortDir]);

  // Lista filtrada y ordenada de tags (incluye búsqueda por sinónimos)
  const filteredTags = useMemo(() => {
    const q = normalizeSearchText(tagSearch);
    const base = !q
      ? [...tagsList]
      : tagsList.filter(
          (tag) =>
            normalizeSearchText(tag.name).includes(q) ||
            normalizeSearchText(tag.id).includes(q) ||
            (Array.isArray(tag.synonyms) &&
              tag.synonyms.some((syn) => normalizeSearchText(syn).includes(q)))
        );
    const dir = tagSortDir === "asc" ? 1 : -1;
    return base.sort((a, b) => {
      if (tagSortField === "count") {
        const diff = (a.placesCount - b.placesCount) * dir;
        if (diff !== 0) return diff;
      }
      return a.name.localeCompare(b.name, "es", { sensitivity: "base" }) * dir;
    });
  }, [tagsList, tagSearch, tagSortField, tagSortDir]);

  // Paginación de ocasiones
  const occTotalPages = Math.max(1, Math.ceil(filteredOccasions.length / occPageSize));
  const safeOccPage = Math.min(Math.max(1, occPage), occTotalPages);
  const paginatedOccasions = useMemo(() => {
    const start = (safeOccPage - 1) * occPageSize;
    return filteredOccasions.slice(start, start + occPageSize);
  }, [filteredOccasions, safeOccPage, occPageSize]);

  // Paginación de tags
  const tagTotalPages = Math.max(1, Math.ceil(filteredTags.length / tagPageSize));
  const safeTagPage = Math.min(Math.max(1, tagPage), tagTotalPages);
  const paginatedTags = useMemo(() => {
    const start = (safeTagPage - 1) * tagPageSize;
    return filteredTags.slice(start, start + tagPageSize);
  }, [filteredTags, safeTagPage, tagPageSize]);

  // Categorías y tags vacías disponibles
  const emptyOccasions = useMemo(() => {
    return occasionsList.filter((o) => o.placesCount === 0);
  }, [occasionsList]);

  const emptyTags = useMemo(() => {
    return tagsList.filter((t) => t.placesCount === 0);
  }, [tagsList]);

  const similarTagClusters = useMemo(() => findSimilarTagClusters(tagsList), [tagsList]);
  const [bulkTagMergeOpen, setBulkTagMergeOpen] = useState(false);
  const [bulkTagMergeTarget, setBulkTagMergeTarget] = useState("");
  const [mergingClusterIdx, setMergingClusterIdx] = useState<number | null>(null);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiTagLoading, setAiTagLoading] = useState<"duplicates" | "synonyms" | null>(null);
  const [aiTagClusters, setAiTagClusters] = useState<SimilarTagCluster[]>([]);
  const [aiTagMode, setAiTagMode] = useState<"duplicates" | "synonyms">("duplicates");
  const [uncheckedSources, setUncheckedSources] = useState<Set<string>>(new Set());

  function sourceSelectionKey(targetId: string, sourceId: string) {
    return `${targetId}::${sourceId}`;
  }

  function toggleClusterSource(targetId: string, sourceId: string) {
    const key = sourceSelectionKey(targetId, sourceId);
    setUncheckedSources((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  useEffect(() => {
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
  }, []);

  async function handleDetectAiTags(mode: "duplicates" | "synonyms") {
    if (!aiEnabled || aiTagLoading || tagsList.length < 2) return;
    setAiTagLoading(mode);
    setAiTagMode(mode);
    setError(null);
    try {
      const res = await suggestTagMergesWithAiAction(
        tagsList.map((tg) => tg.name),
        mode
      );
      if (res.error) {
        toast(res.error, { kind: "error" });
        return;
      }
      const byName = new Map(tagsList.map((tg) => [tg.name.toLowerCase(), tg]));
      const built: SimilarTagCluster[] = [];
      for (const group of res.groups || []) {
        const target = byName.get(group.canonical.toLowerCase());
        if (!target) continue;
        const sources = group.duplicates
          .map((d) => byName.get(d.toLowerCase()))
          .filter((tg): tg is NonNullable<typeof tg> => Boolean(tg && tg.id !== target.id));
        if (sources.length > 0) {
          built.push({
            suggestedTarget: target,
            sources,
            allTags: [target, ...sources],
          });
        }
      }
      setAiTagClusters(built);
      setUncheckedSources(new Set());
      if (built.length === 0) {
        toast(t("admin_taxonomy.ai_detect_tags_empty"), { kind: "info" });
      }
    } catch {
      toast(t("admin_taxonomy.ai_detect_tags_error"), { kind: "error" });
    } finally {
      setAiTagLoading(null);
    }
  }

  async function handleMergeCluster(cluster: SimilarTagCluster, idx: number) {
    if (loading || mergingClusterIdx !== null) return;
    const activeSources = cluster.sources.filter(
      (s) => !uncheckedSources.has(sourceSelectionKey(cluster.suggestedTarget.id, s.id))
    );
    if (activeSources.length === 0) return;

    setMergingClusterIdx(idx);
    setError(null);
    const sourceIds = activeSources.map((s) => s.id);

    let updatedSynonyms: string[] | null = null;
    if (aiTagClusters.length > 0 && aiTagMode === "synonyms") {
      const targetTag = tagsList.find((tg) => tg.id === cluster.suggestedTarget.id);
      const existingSyns = Array.isArray(targetTag?.synonyms) ? targetTag.synonyms : [];
      const mergedSyns = Array.from(
        new Set([...existingSyns, ...activeSources.map((s) => s.name)])
      );
      const synRes = await updateTagSynonymsAction(
        cluster.suggestedTarget.id,
        mergedSyns,
        explicitGroupId
      );
      if (synRes.synonyms) updatedSynonyms = synRes.synonyms;
    }

    const res = await mergeTagsBatchAction(sourceIds, cluster.suggestedTarget.id, explicitGroupId);
    if (res.error) {
      setError(res.error);
    } else {
      setTagsList((prev) =>
        prev
          .filter((tg) => !sourceIds.includes(tg.id))
          .map((tg) =>
            updatedSynonyms && tg.id === cluster.suggestedTarget.id
              ? { ...tg, synonyms: updatedSynonyms }
              : tg
          )
      );
      setAiTagClusters((prev) =>
        prev.filter((c) => c.suggestedTarget.id !== cluster.suggestedTarget.id)
      );
      setSelectedTagIds((prev) => {
        const next = new Set(prev);
        sourceIds.forEach((id) => next.delete(id));
        return next;
      });
      toast(
        t("admin_taxonomy.merge_batch_toast", {
          count: String(sourceIds.length),
          target: `#${cluster.suggestedTarget.name}`,
        }),
        { kind: "success" }
      );
      onChanged?.();
      router.refresh();
    }
    setMergingClusterIdx(null);
  }

  function handleOpenBulkTagMerge() {
    const selected = tagsList.filter((tg) => selectedTagIds.has(tg.id));
    if (selected.length < 2) return;
    const sorted = [...selected].sort((a, b) => b.placesCount - a.placesCount);
    setBulkTagMergeTarget(sorted[0].id);
    setBulkTagMergeOpen(true);
  }

  async function handleExecuteBulkTagMerge() {
    const target = bulkTagMergeTarget.trim().toLowerCase().replace(/^#+/, "");
    if (!target || selectedTagIds.size < 2) return;
    const sourceIds = Array.from(selectedTagIds).filter((id) => id !== target);
    if (sourceIds.length === 0) return;

    setLoading(true);
    setError(null);
    const res = await mergeTagsBatchAction(sourceIds, target, explicitGroupId);
    if (res.error) {
      setError(res.error);
    } else {
      setTagsList((prev) => prev.filter((tg) => !sourceIds.includes(tg.id)));
      setAiTagClusters((prev) => prev.filter((c) => c.suggestedTarget.id !== target));
      setSelectedTagIds(new Set());
      setBulkTagMergeOpen(false);
      toast(
        t("admin_taxonomy.merge_batch_toast", {
          count: String(sourceIds.length),
          target: `#${target}`,
        }),
        { kind: "success" }
      );
      onChanged?.();
      router.refresh();
    }
    setLoading(false);
  }

  // Manejadores de selección múltiple - Ocasiones
  function toggleOccasionSelection(id: string) {
    setSelectedOccasionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisibleOccasions() {
    const visibleIds = filteredOccasions.map((o) => o.id);
    const allSelected = visibleIds.every((id) => selectedOccasionIds.has(id));
    setSelectedOccasionIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  // Manejadores de selección múltiple - Tags
  function toggleTagSelection(id: string) {
    setSelectedTagIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisibleTags() {
    const visibleIds = filteredTags.map((t) => t.id);
    const allSelected = visibleIds.every((id) => selectedTagIds.has(id));
    setSelectedTagIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  // Crear nueva ocasión
  async function handleCreateOccasion(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMessage(null);
    const formData = new FormData(e.currentTarget);
    const res = await createOccasionAction(formData, explicitGroupId);
    setLoading(false);
    if (res.error) {
      setError(res.error);
    } else {
      setNewOccasionName("");
      setSuccessMessage(t("admin_taxonomy.created_success_occasion"));
      onChanged?.();
      router.refresh();
      setTimeout(() => setSuccessMessage(null), 3500);
    }
  }

  // Renombrar
  async function handleSaveRename() {
    if (!editingItem || !editingItem.name.trim()) return;
    setLoading(true);
    setError(null);
    if (editingItem.type === "occasion") {
      await renameOccasionAction(
        editingItem.id,
        editingItem.name,
        editingItem.icon,
        explicitGroupId
      );
      setOccasionsList((prev) =>
        prev.map((o) =>
          o.id === editingItem.id
            ? { ...o, name: editingItem.name, icon: editingItem.icon || o.icon }
            : o
        )
      );
    } else {
      await renameTagAction(editingItem.id, editingItem.name, explicitGroupId);
      setTagsList((prev) =>
        prev.map((t) =>
          t.id === editingItem.id ? { ...t, name: editingItem.name } : t
        )
      );
    }
    onChanged?.();
    router.refresh();
    setLoading(false);
    setEditingItem(null);
  }

  // Confirmar eliminación individual (con reasignación o desvinculación)
  async function handleConfirmDelete() {
    if (!itemToDelete) return;
    setLoading(true);
    setError(null);
    const replacement = deleteMode === "reassign" ? replacementTarget : undefined;
    const deletedId = itemToDelete.id;
    const deletedName = itemToDelete.name;

    if (itemToDelete.type === "occasion") {
      const res = await deleteOccasionAction(deletedId, replacement, explicitGroupId);
      if (res?.error) {
        setError(res.error);
        toast(res.error, { kind: "error" });
      } else {
        setOccasionsList((prev) => prev.filter((o) => o.id !== deletedId));
        setSelectedOccasionIds((prev) => {
          const next = new Set(prev);
          next.delete(deletedId);
          return next;
        });
        const msg = t("admin_taxonomy.single_delete_success_occasion", { name: deletedName });
        setSuccessMessage(msg);
        toast(msg, { kind: "success" });
        setTimeout(() => setSuccessMessage(null), 4000);
      }
    } else {
      const res = await deleteTagAction(deletedId, replacement, explicitGroupId);
      if (res?.error) {
        setError(res.error);
        toast(res.error, { kind: "error" });
      } else {
        setTagsList((prev) => prev.filter((t) => t.id !== deletedId));
        setSelectedTagIds((prev) => {
          const next = new Set(prev);
          next.delete(deletedId);
          return next;
        });
        const msg = t("admin_taxonomy.single_delete_success_tag", { name: deletedName });
        setSuccessMessage(msg);
        toast(msg, { kind: "success" });
        setTimeout(() => setSuccessMessage(null), 4000);
      }
    }

    onChanged?.();
    router.refresh();
    setLoading(false);
    setItemToDelete(null);
  }

  // Confirmar combinación (fusión)
  async function handleConfirmMerge() {
    if (!itemToMerge || !mergeTarget) return;
    setLoading(true);
    setError(null);

    if (itemToMerge.type === "occasion") {
      const sourceId = itemToMerge.id;
      await mergeOccasionsAction(sourceId, mergeTarget, explicitGroupId);
      setOccasionsList((prev) => prev.filter((o) => o.id !== sourceId));
      setSelectedOccasionIds((prev) => {
        const next = new Set(prev);
        next.delete(sourceId);
        return next;
      });
    } else {
      const sourceId = itemToMerge.id;
      await mergeTagsAction(sourceId, mergeTarget, explicitGroupId);
      setTagsList((prev) => prev.filter((t) => t.id !== sourceId));
      setSelectedTagIds((prev) => {
        const next = new Set(prev);
        next.delete(sourceId);
        return next;
      });
    }

    onChanged?.();
    router.refresh();
    setLoading(false);
    setItemToMerge(null);
  }

  // Abrir confirmación para eliminar vacías
  function handleOpenDeleteEmpty(type: "occasions" | "tags") {
    if (type === "occasions") {
      if (emptyOccasions.length === 0) return;
      setEmptyConfirmModal({
        type: "occasions",
        items: emptyOccasions.map((o) => ({ id: o.id, name: o.name, icon: o.icon })),
      });
    } else {
      if (emptyTags.length === 0) return;
      setEmptyConfirmModal({
        type: "tags",
        items: emptyTags.map((t) => ({ id: t.id, name: t.name })),
      });
    }
  }

  // Ejecutar eliminación de vacías tras confirmación
  async function handleExecuteDeleteEmpty() {
    if (!emptyConfirmModal) return;
    setLoading(true);
    setError(null);

    if (emptyConfirmModal.type === "occasions") {
      const idsToDelete = emptyConfirmModal.items.map((i) => i.id);
      const res = await deleteEmptyOccasionsAction(idsToDelete, explicitGroupId);
      if (res.error) {
        setError(res.error);
      } else {
        setOccasionsList((prev) => prev.filter((o) => !idsToDelete.includes(o.id)));
        setSelectedOccasionIds((prev) => {
          const next = new Set(prev);
          idsToDelete.forEach((id) => next.delete(id));
          return next;
        });
        const msg = t("admin_taxonomy.delete_empty_success_occasions", { count: res.count ?? idsToDelete.length });
        setSuccessMessage(msg);
        toast(msg, { kind: "success" });
        setTimeout(() => setSuccessMessage(null), 3500);
      }
    } else {
      const tagsToDelete = emptyConfirmModal.items.map((i) => i.id);
      const res = await deleteEmptyTagsAction(tagsToDelete, explicitGroupId);
      if (res.error) {
        setError(res.error);
        toast(res.error, { kind: "error" });
      } else {
        setTagsList((prev) => prev.filter((t) => !tagsToDelete.includes(t.id)));
        setSelectedTagIds((prev) => {
          const next = new Set(prev);
          tagsToDelete.forEach((id) => next.delete(id));
          return next;
        });
        const msg = t("admin_taxonomy.delete_empty_success_tags", { count: res.count ?? tagsToDelete.length });
        setSuccessMessage(msg);
        toast(msg, { kind: "success" });
        setTimeout(() => setSuccessMessage(null), 3500);
      }
    }

    onChanged?.();
    router.refresh();
    setLoading(false);
    setEmptyConfirmModal(null);
  }

  // Abrir confirmación para eliminación múltiple seleccionada
  function handleOpenBulkDelete(type: "occasions" | "tags") {
    if (type === "occasions") {
      const ids = Array.from(selectedOccasionIds);
      if (ids.length === 0) return;
      const items = occasionsList
        .filter((o) => ids.includes(o.id))
        .map((o) => ({ id: o.id, name: o.name, icon: o.icon, count: o.placesCount }));
      setBulkDeleteModal({ type: "occasions", ids, items });
    } else {
      const ids = Array.from(selectedTagIds);
      if (ids.length === 0) return;
      const items = tagsList
        .filter((t) => ids.includes(t.id))
        .map((t) => ({ id: t.id, name: t.name, count: t.placesCount }));
      setBulkDeleteModal({ type: "tags", ids, items });
    }
  }

  // Ejecutar eliminación múltiple seleccionada
  async function handleExecuteBulkDelete() {
    if (!bulkDeleteModal) return;
    setLoading(true);
    setError(null);

    if (bulkDeleteModal.type === "occasions") {
      const res = await deleteMultipleOccasionsAction(bulkDeleteModal.ids, explicitGroupId);
      if (res.error) {
        setError(res.error);
      } else {
        setOccasionsList((prev) => prev.filter((o) => !bulkDeleteModal.ids.includes(o.id)));
        setSelectedOccasionIds(new Set());
        const msg = t("admin_taxonomy.bulk_delete_success_occasions", { count: res.count ?? bulkDeleteModal.ids.length });
        setSuccessMessage(msg);
        toast(msg, { kind: "success" });
        setTimeout(() => setSuccessMessage(null), 3500);
      }
    } else {
      const res = await deleteMultipleTagsAction(bulkDeleteModal.ids, explicitGroupId);
      if (res.error) {
        setError(res.error);
        toast(res.error, { kind: "error" });
      } else {
        setTagsList((prev) => prev.filter((t) => !bulkDeleteModal.ids.includes(t.id)));
        setSelectedTagIds(new Set());
        const msg = t("admin_taxonomy.bulk_delete_success_tags", { count: res.count ?? bulkDeleteModal.ids.length });
        setSuccessMessage(msg);
        toast(msg, { kind: "success" });
        setTimeout(() => setSuccessMessage(null), 3500);
      }
    }

    onChanged?.();
    router.refresh();
    setLoading(false);
    setBulkDeleteModal(null);
  }

  const headerMaterialIcon =
    section === "occasions" ? "restaurant_menu" : "sell";
  const headerTitle =
    section === "occasions"
      ? `${t("admin_taxonomy.title_occasions")} (${occasionsList.length})`
      : section === "tags"
      ? `${t("admin_taxonomy.title_tags")} (${tagsList.length})`
      : `${t("admin_taxonomy.title_occasions")} / ${t("admin_taxonomy.title_tags")}`;
  const headerDesc =
    section === "occasions"
      ? t("admin_taxonomy.subtitle_occasions")
      : t("admin_taxonomy.subtitle_tags");

  return (
    <div className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-xs text-left">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/70 dark:border-orange-900/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl leading-none">
              {headerMaterialIcon}
            </span>
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
              {headerTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {headerDesc}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleOpen}
          className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition active:scale-95 cursor-pointer shrink-0"
        >
          {isOpen ? t("common.collapse") : t("common.manage")}
        </button>
      </div>

      {isOpen && (
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4 gm-tab-in">
          {/* Mensajes de feedback */}
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-xs">
              {error}
            </div>
          )}
          {successMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              {successMessage}
            </div>
          )}

          {/* Selector de Pestañas (solo si no se ha fijado una sección específica) */}
          {!section && (
            <SegmentedTabs
              value={currentTab}
              onChange={(val) => setActiveTab(val)}
              variant="neutral"
              fullWidth
              items={[
                {
                  id: "occasions",
                  label: t("admin_taxonomy.title_occasions"),
                  badge: occasionsList.length,
                },
                {
                  id: "tags",
                  label: t("admin_taxonomy.title_tags"),
                  badge: tagsList.length,
                },
              ]}
            />
          )}

          {/* ==================== PESTAÑA 1: CATEGORÍAS ==================== */}
          {currentTab === "occasions" && (
            <div className="space-y-4">
              {/* Barra de herramientas: Buscador y Acciones masivas */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <div className="relative flex-1">
                  <span className="material-symbols-outlined text-base text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none leading-none">
                    search
                  </span>
                  <input
                    type="text"
                    value={occasionSearch}
                    onChange={(e) => setOccasionSearch(e.target.value)}
                    placeholder={t("admin_taxonomy.search_occasions").replace(/^🔍\s*/, "")}
                    className="w-full pl-9 pr-8 py-2 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                  {occasionSearch && (
                    <button
                      type="button"
                      onClick={() => setOccasionSearch("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {/* Botón eliminar vacías */}
                  <button
                    type="button"
                    onClick={() => handleOpenDeleteEmpty("occasions")}
                    disabled={emptyOccasions.length === 0}
                    className={`flex-1 sm:flex-none justify-center px-3 py-2 sm:py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      emptyOccasions.length > 0
                        ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-200 cursor-pointer"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-400 opacity-50 cursor-not-allowed"
                    }`}
                  >
                    <span className="material-symbols-outlined text-sm leading-none">cleaning_services</span>
                    <span>{t("admin_taxonomy.delete_empty", { count: String(emptyOccasions.length) })}</span>
                  </button>

                  {/* Botón eliminar seleccionadas */}
                  {selectedOccasionIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => handleOpenBulkDelete("occasions")}
                      className="flex-1 sm:flex-none justify-center px-3 py-2 sm:py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-sm leading-none">delete</span>
                      <span>{t("admin_taxonomy.delete_selected", { count: String(selectedOccasionIds.size) })}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Barra de selección masiva y ordenación */}
              {filteredOccasions.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-[11px] text-slate-500 font-medium border border-slate-200 dark:border-slate-800">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={
                        filteredOccasions.length > 0 &&
                        filteredOccasions.every((o) => selectedOccasionIds.has(o.id))
                      }
                      onChange={toggleAllVisibleOccasions}
                      className="w-3.5 h-3.5 rounded text-amber-500 focus:ring-0 cursor-pointer"
                    />
                    <span>{t("admin_taxonomy.select_all_visible", { count: String(filteredOccasions.length) })}</span>
                  </label>
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => toggleOccSort("name")}
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                        occSortField === "name"
                          ? "bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300"
                          : "hover:bg-slate-200/70 dark:hover:bg-slate-700/60 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <span>{t("common.sort_title")}</span>
                      <span className="material-symbols-outlined text-[13px] leading-none">
                        {occSortField === "name"
                          ? occSortDir === "asc"
                            ? "arrow_upward"
                            : "arrow_downward"
                          : "unfold_more"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleOccSort("count")}
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                        occSortField === "count"
                          ? "bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300"
                          : "hover:bg-slate-200/70 dark:hover:bg-slate-700/60 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <span>{t("common.sort_count")}</span>
                      <span className="material-symbols-outlined text-[13px] leading-none">
                        {occSortField === "count"
                          ? occSortDir === "asc"
                            ? "arrow_upward"
                            : "arrow_downward"
                          : "unfold_more"}
                      </span>
                    </button>
                    {selectedOccasionIds.size > 0 && (
                      <span className="font-semibold text-amber-600 dark:text-amber-400 pl-1">
                        ({selectedOccasionIds.size})
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Listado de categorías */}
              <div className="space-y-2">
                {paginatedOccasions.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">
                    {t("admin_taxonomy.no_categories_found")}
                  </p>
                ) : (
                  paginatedOccasions.map((occ) => {
                    const isSelected = selectedOccasionIds.has(occ.id);
                    const isEmpty = occ.placesCount === 0;

                    return (
                      <div
                        key={occ.id}
                        className={`p-2.5 rounded-xl border transition flex items-center justify-between text-xs ${
                          isSelected
                            ? "border-orange-500 dark:border-orange-600 bg-orange-500/10"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleOccasionSelection(occ.id)}
                            className="w-3.5 h-3.5 rounded text-amber-500 focus:ring-0 cursor-pointer shrink-0"
                          />
                          <span className="text-base shrink-0 inline-flex items-center justify-center w-5 h-5">
                            <OccasionIcon icon={occ.icon} msClassName="text-[18px]" />
                          </span>
                          <div className="truncate">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {occ.name}
                            </span>
                            <span className="ml-2 text-[11px] text-slate-400">
                              ({occ.placesCount} {occ.placesCount === 1 ? t("places.locale_single") : t("places.locales_count")})
                            </span>
                            {isEmpty && (
                              <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                {t("admin_taxonomy.empty_badge")}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() =>
                              setEditingItem({
                                type: "occasion",
                                id: occ.id,
                                name: occ.name,
                                icon: occ.icon,
                              })
                            }
                            className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] hover:bg-slate-300 transition cursor-pointer"
                            title={t("common.edit")}
                            aria-label={t("common.edit")}
                          >
                            <span className="material-symbols-outlined text-[15px] leading-none">edit</span>
                          </button>
                          <button
                            onClick={() => {
                              setItemToMerge({ type: "occasion", id: occ.id, name: occ.name });
                              const other = alphabeticalOccasions.find((o) => o.id !== occ.id);
                              setMergeTarget(other?.id || "");
                            }}
                            className="px-2 py-1 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] hover:bg-amber-200 transition cursor-pointer"
                            title={t("admin_taxonomy.merge_title")}
                            aria-label={t("admin_taxonomy.merge_title")}
                          >
                            <span className="material-symbols-outlined text-[15px] leading-none">merge</span>
                          </button>
                          <button
                            onClick={() => {
                              setItemToDelete({
                                type: "occasion",
                                id: occ.id,
                                name: occ.name,
                                count: occ.placesCount,
                              });
                              const other = alphabeticalOccasions.find((o) => o.id !== occ.id);
                              setReplacementTarget(other?.id || "");
                              setDeleteMode(occ.placesCount > 0 ? "reassign" : "detach");
                            }}
                            className="px-2 py-1 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-[11px] hover:bg-red-200 transition cursor-pointer"
                            title={t("common.delete")}
                            aria-label={t("common.delete")}
                          >
                            <span className="material-symbols-outlined text-[15px] leading-none">delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <PaginationBar
                currentPage={safeOccPage}
                totalItems={filteredOccasions.length}
                pageSize={occPageSize}
                onPageChange={setOccPage}
                onPageSizeChange={setOccPageSize}
                itemLabel={t("places.plans_title")}
                storageKey="occasions"
              />

              {/* Formulario para añadir nueva categoría */}
              <form
                onSubmit={handleCreateOccasion}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3"
              >
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {t("admin_taxonomy.create_category_title")}
                </h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    name="name"
                    required
                    value={newOccasionName}
                    onChange={(e) => setNewOccasionName(e.target.value)}
                    placeholder={t("admin_taxonomy.category_name_placeholder")}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                  <button
                    type="submit"
                    disabled={loading || !newOccasionName.trim()}
                    className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition active:scale-95 disabled:opacity-40 cursor-pointer"
                  >
                    {t("admin_taxonomy.save_btn")}
                  </button>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1.5">
                    {t("admin_taxonomy.choose_emoji")}
                  </span>
                  <OccasionIconPicker
                    value={newOccasionIcon}
                    onChange={setNewOccasionIcon}
                  />
                  <input type="hidden" name="icon" value={newOccasionIcon} />
                </div>
              </form>
            </div>
          )}

          {/* ==================== PESTAÑA 2: ETIQUETAS ==================== */}
          {currentTab === "tags" && (
            <div className="space-y-4">
              {/* Barra de herramientas: Buscador y Acciones masivas */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <div className="relative flex-1">
                  <span className="material-symbols-outlined text-base text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none leading-none">
                    search
                  </span>
                  <input
                    type="text"
                    value={tagSearch}
                    onChange={(e) => setTagSearch(e.target.value)}
                    placeholder={t("admin_taxonomy.search_tags").replace(/^🔍\s*/, "")}
                    className="w-full pl-9 pr-8 py-2 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                  {tagSearch && (
                    <button
                      type="button"
                      onClick={() => setTagSearch("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {/* Botón eliminar vacías */}
                  <button
                    type="button"
                    onClick={() => handleOpenDeleteEmpty("tags")}
                    disabled={emptyTags.length === 0}
                    className={`flex-1 sm:flex-none justify-center px-3 py-2 sm:py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      emptyTags.length > 0
                        ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-200 cursor-pointer"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-400 opacity-50 cursor-not-allowed"
                    }`}
                  >
                    <span className="material-symbols-outlined text-sm leading-none">cleaning_services</span>
                    <span>{t("admin_taxonomy.delete_empty", { count: String(emptyTags.length) })}</span>
                  </button>

                  {/* Botón fusionar seleccionadas */}
                  {selectedTagIds.size >= 2 && (
                    <button
                      type="button"
                      onClick={handleOpenBulkTagMerge}
                      className="flex-1 sm:flex-none justify-center px-3 py-2 sm:py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-sm leading-none">call_merge</span>
                      <span>{t("admin_taxonomy.merge_selected", { count: String(selectedTagIds.size) })}</span>
                    </button>
                  )}

                  {/* Botón eliminar seleccionadas */}
                  {selectedTagIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => handleOpenBulkDelete("tags")}
                      className="flex-1 sm:flex-none justify-center px-3 py-2 sm:py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-sm leading-none">delete</span>
                      <span>{t("admin_taxonomy.delete_selected", { count: String(selectedTagIds.size) })}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Sugerencias de etiquetas duplicadas y sinónimos (solo en pestaña Etiquetas) */}
              {(similarTagClusters.length > 0 || aiTagClusters.length > 0 || (aiEnabled && tagsList.length >= 2)) && (
                <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/50 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-sm text-indigo-600 dark:text-indigo-400 leading-none">
                        {aiTagClusters.length > 0 && aiTagMode === "synonyms"
                          ? "translate"
                          : "auto_fix_high"}
                      </span>
                      <span>
                        {aiTagClusters.length > 0 && aiTagMode === "synonyms"
                          ? t("admin_taxonomy.ai_syns_panel_title", {
                              count: String(aiTagClusters.length),
                            })
                          : t("admin_taxonomy.similar_tags_title", {
                              count: String(aiTagClusters.length || similarTagClusters.length),
                            })}
                      </span>
                    </p>
                    {aiEnabled && tagsList.length >= 2 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          disabled={aiTagLoading !== null}
                          onClick={() => handleDetectAiTags("duplicates")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-[11px] font-bold transition cursor-pointer shrink-0"
                        >
                          <span
                            className={`material-symbols-outlined text-[13px] leading-none ${
                              aiTagLoading === "duplicates" ? "animate-spin" : ""
                            }`}
                          >
                            {aiTagLoading === "duplicates" ? "progress_activity" : "auto_awesome"}
                          </span>
                          <span>
                            {aiTagLoading === "duplicates"
                              ? t("admin_taxonomy.ai_detect_tags_loading")
                              : t("admin_taxonomy.ai_detect_tags_btn")}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={aiTagLoading !== null}
                          onClick={() => handleDetectAiTags("synonyms")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 disabled:opacity-60 text-[11px] font-bold transition cursor-pointer shrink-0"
                        >
                          <span
                            className={`material-symbols-outlined text-[13px] leading-none ${
                              aiTagLoading === "synonyms" ? "animate-spin" : ""
                            }`}
                          >
                            {aiTagLoading === "synonyms" ? "progress_activity" : "translate"}
                          </span>
                          <span>
                            {aiTagLoading === "synonyms"
                              ? t("admin_taxonomy.ai_detect_tags_loading")
                              : t("admin_taxonomy.ai_detect_syns_btn")}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {(aiTagClusters.length > 0 ? aiTagClusters : similarTagClusters)
                      .slice(0, 8)
                      .map((cluster, idx) => {
                        const checkedCount = cluster.sources.filter(
                          (s) =>
                            !uncheckedSources.has(
                              sourceSelectionKey(cluster.suggestedTarget.id, s.id)
                            )
                        ).length;
                        return (
                          <div
                            key={cluster.suggestedTarget.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/40 text-xs"
                          >
                            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                              <span className="px-2 py-0.5 rounded-full font-bold text-[11px] bg-indigo-600 text-white">
                                #{cluster.suggestedTarget.name} ({cluster.suggestedTarget.placesCount})
                              </span>
                              {cluster.sources.map((tg) => {
                                const isChecked = !uncheckedSources.has(
                                  sourceSelectionKey(cluster.suggestedTarget.id, tg.id)
                                );
                                return (
                                  <label
                                    key={tg.id}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[11px] cursor-pointer select-none border transition ${
                                      isChecked
                                        ? "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200"
                                        : "bg-slate-100 dark:bg-slate-800 border-transparent text-slate-400 line-through"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() =>
                                        toggleClusterSource(cluster.suggestedTarget.id, tg.id)
                                      }
                                      className="w-3 h-3 rounded text-indigo-600 focus:ring-0 cursor-pointer"
                                    />
                                    <span>
                                      #{tg.name} ({tg.placesCount})
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                            <button
                              type="button"
                              disabled={
                                mergingClusterIdx === idx || loading || checkedCount === 0
                              }
                              onClick={() => handleMergeCluster(cluster, idx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-40 shrink-0"
                            >
                              <span className="material-symbols-outlined text-xs leading-none">
                                {aiTagClusters.length > 0 && aiTagMode === "synonyms"
                                  ? "translate"
                                  : "call_merge"}
                              </span>
                              <span>
                                {aiTagClusters.length > 0 && aiTagMode === "synonyms"
                                  ? t("admin_taxonomy.ai_unify_as_synonyms", {
                                      target: `#${cluster.suggestedTarget.name}`,
                                    })
                                  : t("admin_taxonomy.unify_into", {
                                      target: `#${cluster.suggestedTarget.name}`,
                                    })}
                                {checkedCount !== cluster.sources.length
                                  ? ` (${checkedCount})`
                                  : ""}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Barra de selección masiva y ordenación */}
              {filteredTags.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-[11px] text-slate-500 font-medium border border-slate-200 dark:border-slate-800">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={
                        filteredTags.length > 0 &&
                        filteredTags.every((t) => selectedTagIds.has(t.id))
                      }
                      onChange={toggleAllVisibleTags}
                      className="w-3.5 h-3.5 rounded text-amber-500 focus:ring-0 cursor-pointer"
                    />
                    <span>{t("admin_taxonomy.select_all_visible", { count: String(filteredTags.length) })}</span>
                  </label>
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => toggleTagSort("name")}
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                        tagSortField === "name"
                          ? "bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300"
                          : "hover:bg-slate-200/70 dark:hover:bg-slate-700/60 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <span>{t("common.sort_title")}</span>
                      <span className="material-symbols-outlined text-[13px] leading-none">
                        {tagSortField === "name"
                          ? tagSortDir === "asc"
                            ? "arrow_upward"
                            : "arrow_downward"
                          : "unfold_more"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTagSort("count")}
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                        tagSortField === "count"
                          ? "bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300"
                          : "hover:bg-slate-200/70 dark:hover:bg-slate-700/60 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <span>{t("common.sort_count")}</span>
                      <span className="material-symbols-outlined text-[13px] leading-none">
                        {tagSortField === "count"
                          ? tagSortDir === "asc"
                            ? "arrow_upward"
                            : "arrow_downward"
                          : "unfold_more"}
                      </span>
                    </button>
                    {selectedTagIds.size > 0 && (
                      <span className="font-semibold text-amber-600 dark:text-amber-400 pl-1">
                        ({selectedTagIds.size})
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Listado de etiquetas */}
              <div className="space-y-1.5">
                {paginatedTags.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">
                    {t("admin_taxonomy.no_tags_found")}
                  </p>
                ) : (
                  paginatedTags.map((tag) => {
                    const isSelected = selectedTagIds.has(tag.id);
                    const isEmpty = tag.placesCount === 0;

                    return (
                      <div
                        key={tag.id}
                        className={`p-2.5 rounded-xl border transition text-xs space-y-2 ${
                          isSelected
                            ? "border-orange-500 dark:border-orange-600 bg-orange-500/10"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleTagSelection(tag.id)}
                              className="w-3.5 h-3.5 mt-0.5 rounded text-amber-500 focus:ring-0 cursor-pointer shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                                <span className="font-semibold text-slate-800 dark:text-slate-200 break-words">
                                  #{tag.name}
                                </span>
                                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                                  ({tag.placesCount} {tag.placesCount === 1 ? t("places.locale_single") : t("places.locales_count")})
                                </span>
                                {isEmpty && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                    {t("admin_taxonomy.empty_badge")}
                                  </span>
                                )}
                              </div>
                              {Array.isArray(tag.synonyms) && tag.synonyms.length > 0 && (
                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                  <span className="text-[10px] font-bold text-indigo-500 dark:text-indigo-400">
                                    =
                                  </span>
                                  {tag.synonyms.map((syn) => (
                                    <span
                                      key={syn}
                                      className="px-1.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/50 text-[10px] font-semibold"
                                    >
                                      {syn}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (editingSynonymsTagId === tag.id) {
                                  setEditingSynonymsTagId(null);
                                } else {
                                  setEditingSynonymsTagId(tag.id);
                                  setSynonymsDraft((tag.synonyms || []).join(", "));
                                }
                              }}
                              className={`px-2 py-1 rounded text-[11px] transition cursor-pointer ${
                                editingSynonymsTagId === tag.id
                                  ? "bg-indigo-600 text-white"
                                  : "bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-200"
                              }`}
                              title={t("admin_taxonomy.synonyms_btn")}
                              aria-label={t("admin_taxonomy.synonyms_btn")}
                            >
                              <span className="material-symbols-outlined text-[15px] leading-none">
                                translate
                              </span>
                            </button>
                            <button
                              onClick={() =>
                                setEditingItem({ type: "tag", id: tag.id, name: tag.name })
                              }
                              className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] hover:bg-slate-300 transition cursor-pointer"
                              title={t("common.edit")}
                              aria-label={t("common.edit")}
                            >
                              <span className="material-symbols-outlined text-[15px] leading-none">edit</span>
                            </button>
                            <button
                              onClick={() => {
                                setItemToMerge({ type: "tag", id: tag.id, name: tag.name });
                                const other = alphabeticalTags.find((t) => t.id !== tag.id);
                                setMergeTarget(other?.id || "");
                              }}
                              className="px-2 py-1 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] hover:bg-amber-200 transition cursor-pointer"
                              title={t("admin_taxonomy.merge_title")}
                              aria-label={t("admin_taxonomy.merge_title")}
                            >
                              <span className="material-symbols-outlined text-[15px] leading-none">merge</span>
                            </button>
                            <button
                              onClick={() => {
                                setItemToDelete({
                                  type: "tag",
                                  id: tag.id,
                                  name: tag.name,
                                  count: tag.placesCount,
                                });
                                const other = alphabeticalTags.find((t) => t.id !== tag.id);
                                setReplacementTarget(other?.id || "");
                                setDeleteMode(tag.placesCount > 0 ? "reassign" : "detach");
                              }}
                              className="px-2 py-1 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-[11px] hover:bg-red-200 transition cursor-pointer"
                              title={t("common.delete")}
                              aria-label={t("common.delete")}
                            >
                              <span className="material-symbols-outlined text-[15px] leading-none">delete</span>
                            </button>
                          </div>
                        </div>

                        {editingSynonymsTagId === tag.id && (
                          <div className="pt-2 border-t border-indigo-200/60 dark:border-indigo-900/50 space-y-2 w-full">
                            <input
                              type="text"
                              value={synonymsDraft}
                              onChange={(e) => setSynonymsDraft(e.target.value)}
                              placeholder={t("admin_taxonomy.synonyms_placeholder")}
                              title={t("admin_taxonomy.synonyms_hint")}
                              className="w-full px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                            />
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {aiEnabled && (
                                <button
                                  type="button"
                                  disabled={suggestingSynonyms}
                                  onClick={() => handleSuggestSynonymsWithAi(tag.name)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-[11px] font-bold cursor-pointer disabled:opacity-50 mr-auto"
                                >
                                  <span
                                    className={`material-symbols-outlined text-[14px] leading-none ${
                                      suggestingSynonyms ? "animate-spin" : ""
                                    }`}
                                  >
                                    {suggestingSynonyms ? "progress_activity" : "auto_awesome"}
                                  </span>
                                  <span>
                                    {suggestingSynonyms
                                      ? t("admin_taxonomy.ai_suggest_synonyms_loading")
                                      : t("admin_taxonomy.ai_suggest_synonyms_btn")}
                                  </span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingSynonymsTagId(null)}
                                className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                              >
                                {t("common.cancel")}
                              </button>
                              <button
                                type="button"
                                disabled={savingSynonyms}
                                onClick={() => handleSaveSynonyms(tag.id, tag.name)}
                                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                {t("common.save")}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <PaginationBar
                currentPage={safeTagPage}
                totalItems={filteredTags.length}
                pageSize={tagPageSize}
                onPageChange={setTagPage}
                onPageSizeChange={setTagPageSize}
                itemLabel={t("admin_taxonomy.title_tags")}
                storageKey="tags"
              />
            </div>
          )}
        </div>
      )}

      {/* ==================== MODAL: CONFIRMAR ELIMINACIÓN DE ELEMENTOS VACÍOS ==================== */}
      {emptyConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 gm-backdrop-in">
          <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 shadow-2xl space-y-4 gm-modal-in">
            <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
              <span className="material-symbols-outlined text-2xl leading-none">cleaning_services</span>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t(
                  emptyConfirmModal.type === "occasions"
                    ? "admin_taxonomy.delete_empty_title_occasions"
                    : "admin_taxonomy.delete_empty_title_tags",
                  { count: emptyConfirmModal.items.length }
                )}
              </h4>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t(
                emptyConfirmModal.type === "occasions"
                  ? "admin_taxonomy.delete_empty_desc_occasions"
                  : "admin_taxonomy.delete_empty_desc_tags",
                { count: emptyConfirmModal.items.length }
              )}
            </p>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 max-h-48 overflow-y-auto space-y-1.5">
              {emptyConfirmModal.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 py-0.5"
                >
                  <span className="text-slate-400 text-[10px]">•</span>
                  {item.icon && <OccasionIcon icon={item.icon} className="text-sm" msClassName="text-[15px]" />}
                  <span className="font-semibold">
                    {emptyConfirmModal.type === "tags" ? `#${item.name}` : item.name}
                  </span>
                  <span className="text-[11px] text-slate-400">({item.id})</span>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-500 italic">
              {t("admin_taxonomy.delete_empty_irreversible")}
            </p>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEmptyConfirmModal(null)}
                className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={handleExecuteDeleteEmpty}
                disabled={loading}
                className="flex-1 py-2 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                {loading
                  ? t("admin_taxonomy.deleting")
                  : t("admin_taxonomy.delete_empty_confirm_btn", { count: emptyConfirmModal.items.length })}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: CONFIRMAR ELIMINACIÓN MÚLTIPLE POR SELECCIÓN ==================== */}
      {bulkDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 gm-backdrop-in">
          <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 shadow-2xl space-y-4 gm-modal-in">
            <div className="flex items-center gap-2.5 text-red-600 dark:text-red-400">
              <span className="material-symbols-outlined text-2xl leading-none">delete</span>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t(
                  bulkDeleteModal.type === "occasions"
                    ? "admin_taxonomy.bulk_delete_title_occasions"
                    : "admin_taxonomy.bulk_delete_title_tags",
                  { count: bulkDeleteModal.ids.length }
                )}
              </h4>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t(
                bulkDeleteModal.type === "occasions"
                  ? "admin_taxonomy.bulk_delete_desc_occasions"
                  : "admin_taxonomy.bulk_delete_desc_tags",
                { count: bulkDeleteModal.ids.length }
              )}
            </p>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 max-h-48 overflow-y-auto space-y-1.5">
              {bulkDeleteModal.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between text-xs text-slate-800 dark:text-slate-200 py-0.5"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="text-slate-400 text-[10px]">•</span>
                    {item.icon && <OccasionIcon icon={item.icon} className="text-sm" msClassName="text-[15px]" />}
                    <span className="font-semibold truncate">
                      {bulkDeleteModal.type === "tags" ? `#${item.name}` : item.name}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {item.count === 1
                      ? t("admin_taxonomy.category_place_count", { count: item.count })
                      : t("admin_taxonomy.category_places_count", { count: item.count })}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBulkDeleteModal(null)}
                className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={handleExecuteBulkDelete}
                disabled={loading}
                className="flex-1 py-2 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                {loading
                  ? t("admin_taxonomy.deleting")
                  : t("admin_taxonomy.delete_selected", { count: bulkDeleteModal.ids.length })}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 1: ELIMINACIÓN INDIVIDUAL CON REASIGNACIÓN ==================== */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 gm-backdrop-in">
          <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 shadow-xl space-y-4 gm-modal-in">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t(
                itemToDelete.type === "occasion"
                  ? "admin_taxonomy.single_delete_title_occasion"
                  : "admin_taxonomy.single_delete_title_tag",
                { name: itemToDelete.name }
              )}
            </h4>

            {itemToDelete.count > 0 ? (
              <div className="space-y-3">
                <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-xl border border-amber-200 dark:border-amber-900/50">
                  {itemToDelete.count === 1
                    ? t("admin_taxonomy.assigned_warning_one")
                    : t("admin_taxonomy.assigned_warning", { count: itemToDelete.count })}
                </p>

                <div className="space-y-2 text-xs">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="delMode"
                      checked={deleteMode === "reassign"}
                      onChange={() => setDeleteMode("reassign")}
                      className="mt-0.5"
                    />
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {t("admin_taxonomy.reassign_radio")}
                      </span>
                      <p className="text-slate-500 text-[11px]">
                        {t("admin_taxonomy.reassign_hint")}
                      </p>
                    </div>
                  </label>

                  {deleteMode === "reassign" && (
                    <div className="pl-5 pt-1">
                      <select
                        value={replacementTarget}
                        onChange={(e) => setReplacementTarget(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
                      >
                        {itemToDelete.type === "occasion"
                          ? alphabeticalOccasions
                              .filter((o) => o.id !== itemToDelete.id)
                              .map((o) => (
                                <option key={o.id} value={o.id}>
                                  {formatOccasionOptionLabel(o.icon, o.name)} ({o.placesCount})
                                </option>
                              ))
                          : alphabeticalTags
                              .filter((t) => t.id !== itemToDelete.id)
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  #{t.name} ({t.placesCount})
                                </option>
                              ))}
                      </select>
                    </div>
                  )}

                  <label className="flex items-start gap-2 cursor-pointer pt-1">
                    <input
                      type="radio"
                      name="delMode"
                      checked={deleteMode === "detach"}
                      onChange={() => setDeleteMode("detach")}
                      className="mt-0.5"
                    />
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {t("admin_taxonomy.detach_radio")}
                      </span>
                      <p className="text-slate-500 text-[11px]">
                        {itemToDelete.type === "occasion"
                          ? t("admin_taxonomy.single_delete_leave_empty_occasion")
                          : t("admin_taxonomy.single_delete_leave_empty_tag")}
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                {t("admin_taxonomy.single_delete_safe_hint")}
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={loading}
                className="flex-1 py-2 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                {loading ? t("admin_taxonomy.deleting") : t("common.delete")}
              </button>
            </div>
          </div>
        </div>
      )}

      <TaxonomyActionModals
        loading={loading}
        alphabeticalOccasions={alphabeticalOccasions}
        alphabeticalTags={alphabeticalTags}
        tagsList={tagsList}
        itemToMerge={itemToMerge}
        mergeTarget={mergeTarget}
        onMergeTargetChange={setMergeTarget}
        onCloseMerge={() => setItemToMerge(null)}
        onConfirmMerge={handleConfirmMerge}
        bulkTagMergeOpen={bulkTagMergeOpen}
        selectedTagIds={selectedTagIds}
        bulkTagMergeTarget={bulkTagMergeTarget}
        onBulkTagMergeTargetChange={setBulkTagMergeTarget}
        onCloseBulkTagMerge={() => setBulkTagMergeOpen(false)}
        onConfirmBulkTagMerge={handleExecuteBulkTagMerge}
        editingItem={editingItem}
        onEditingItemChange={setEditingItem}
        onSaveRename={handleSaveRename}
      />
    </div>
  );
}
