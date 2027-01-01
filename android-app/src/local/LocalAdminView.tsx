import React, { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../../../src/lib/i18n/client";
import {
  getLocalDishesMap,
  getLocalLists,
  getLocalOccasions,
  getLocalPlaces,
  getLocalQuickNotes,
  getLocalSavedFilters,
  getLocalTags,
  getLocalTrash,
  newLocalId,
  saveLocalDishesMap,
  saveLocalLists,
  saveLocalOccasions,
  saveLocalPlaces,
  saveLocalQuickNotes,
  saveLocalSavedFilters,
  saveLocalTags,
  saveLocalTrash,
  seedLocalDemoPlaces,
} from "./localStore";
import type { PlaceWithDetails } from "../../../src/lib/actions/places";
import { navigateAndroidRoute } from "../shims/next/link";
import { AiSettingsCard } from "../../../src/components/admin/AiSettingsCard";
import { BulkAiAuditModal } from "../../../src/components/admin/BulkAiAuditModal";
import {
  getAiStatusAction,
  suggestTagMergesWithAiAction,
  suggestTagSynonymsWithAiAction,
} from "../shims/actions/ai";
import { CustomSelect } from "../../../src/components/ui/CustomSelect";
import {
  clearLocalGooglePlacesKey,
  getLocalGooglePlacesKey,
  getLocalGooglePlacesLimit,
  getLocalGooglePlacesUsage,
  maskLocalGooglePlacesKey,
  resetLocalGooglePlacesUsage,
  saveLocalGooglePlacesKey,
  saveLocalGooglePlacesLimit,
  testLocalGooglePlacesKey,
} from "./localGooglePlaces";

const LOCAL_OCCASION_ICONS = [
  { value: "restaurant", label: "Restaurante", icon: "restaurant" },
  { value: "local_bar", label: "Tapas / Bar", icon: "local_bar" },
  { value: "local_cafe", label: "Café / Merienda", icon: "local_cafe" },
  { value: "bakery_dining", label: "Desayuno / Brunch", icon: "bakery_dining" },
  { value: "sports_bar", label: "Cervezas", icon: "sports_bar" },
  { value: "wine_bar", label: "Vinos / Copas", icon: "wine_bar" },
  { value: "favorite", label: "Cita / Especial", icon: "favorite" },
  { value: "celebration", label: "Grupos / Celebración", icon: "celebration" },
  { value: "fastfood", label: "Informal / Rápido", icon: "fastfood" },
  { value: "cake", label: "Postres", icon: "cake" },
  { value: "icecream", label: "Heladería", icon: "icecream" },
  { value: "ramen_dining", label: "Ramen / Asiática", icon: "ramen_dining" },
  { value: "local_pizza", label: "Pizza / Italiana", icon: "local_pizza" },
];

interface LocalAdminViewProps {
  onExportBackup: () => void;
  onDataChanged: () => void;
}

type AdminTab = "places" | "taxonomy" | "health" | "ai" | "data";

export function LocalAdminView({ onExportBackup, onDataChanged }: LocalAdminViewProps) {
  const [tab, setTab] = useState<AdminTab>("places");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [newOccName, setNewOccName] = useState("");
  const [newOccIcon, setNewOccIcon] = useState("restaurant");
  const [newTagName, setNewTagName] = useState("");
  const [mergeTagSource, setMergeTagSource] = useState("");
  const [mergeTagTarget, setMergeTagTarget] = useState("");
  const [mergeOccSource, setMergeOccSource] = useState("");
  const [mergeOccTarget, setMergeOccTarget] = useState("");
  const [tick, setTick] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);
  const [googleKeyInput, setGoogleKeyInput] = useState("");
  const [savedGoogleKeyMask, setSavedGoogleKeyMask] = useState<string | null>(() =>
    maskLocalGooglePlacesKey(getLocalGooglePlacesKey())
  );
  const [testingGoogleKey, setTestingGoogleKey] = useState(false);
  const [googleLimitInput, setGoogleLimitInput] = useState(() => String(getLocalGooglePlacesLimit()));
  const [showGoogleGuide, setShowGoogleGuide] = useState(false);
  const googleUsage = useMemo(() => getLocalGooglePlacesUsage(), [tick]);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiWebSearchEnabled, setAiWebSearchEnabled] = useState(false);
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const [showBulkAiAudit, setShowBulkAiAudit] = useState(false);
  const [tagSearch, setTagSearch] = useState("");
  const [aiTagLoading, setAiTagLoading] = useState(false);
  const [aiTagMode, setAiTagMode] = useState<"duplicates" | "synonyms">("duplicates");
  const [aiTagGroups, setAiTagGroups] = useState<Array<{ canonical: string; duplicates: string[] }>>([]);
  const [uncheckedLocalDups, setUncheckedLocalDups] = useState<Set<string>>(new Set());
  const [editingSynTagId, setEditingSynTagId] = useState<string | null>(null);
  const [synDraft, setSynDraft] = useState("");
  const [suggestingSynAi, setSuggestingSynAi] = useState(false);
  const { locale } = useT();

  async function handleSuggestLocalSynonymsAi(tagName: string) {
    if (!aiEnabled || suggestingSynAi) return;
    setSuggestingSynAi(true);
    try {
      const existing = synDraft
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await suggestTagSynonymsWithAiAction({
        tagName,
        existing,
        locale: locale === "en" ? "en" : "es",
      });
      if (res.error) {
        refresh(res.error);
        return;
      }
      const added = res.synonyms || [];
      if (added.length > 0) {
        setSynDraft(Array.from(new Set([...existing, ...added])).join(", "));
      }
    } catch {
      refresh("No se pudieron sugerir sinónimos con IA.");
    } finally {
      setSuggestingSynAi(false);
    }
  }

  function handleSaveLocalTagSynonyms(tagId: string, tagName: string) {
    const cleanList: string[] = [];
    const seen = new Set<string>([tagName.toLowerCase()]);
    for (const raw of synDraft.split(",")) {
      const clean = raw.trim().toLowerCase().replace(/^#+/, "").slice(0, 50);
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      cleanList.push(clean);
      if (cleanList.length >= 25) break;
    }
    saveLocalTags(
      tags.map((t) => (t.id === tagId ? { ...t, synonyms: cleanList } : t))
    );
    setEditingSynTagId(null);
    setSynDraft("");
    refresh(`Sinónimos guardados para #${tagName}.`);
  }

  useEffect(() => {
    let active = true;
    getAiStatusAction()
      .then((s) => {
        if (active) {
          setAiEnabled(s.enabled);
          setAiWebSearchEnabled(Boolean(s.webSearchEnabled));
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
  }, [tab]);

  async function handleDetectAiLocalTags(mode: "duplicates" | "synonyms") {
    if (!aiEnabled || aiTagLoading || tags.length < 2) return;
    setAiTagMode(mode);
    setAiTagLoading(true);
    try {
      const res = await suggestTagMergesWithAiAction(
        tags.map((t) => t.name),
        mode
      );
      if (res.error) {
        refresh(res.error);
        return;
      }
      const groups = res.groups || [];
      setAiTagGroups(groups);
      setUncheckedLocalDups(new Set());
      if (groups.length === 0) {
        refresh(
          mode === "synonyms"
            ? "No se detectaron sinónimos claros entre tus etiquetas."
            : "No se encontraron etiquetas duplicadas."
        );
      }
    } catch {
      refresh("No se pudo analizar las etiquetas con IA.");
    } finally {
      setAiTagLoading(false);
    }
  }

  function handleApplyLocalTagGroup(canonical: string, duplicates: string[]) {
    const selectedDups = duplicates.filter(
      (d) => !uncheckedLocalDups.has(`${canonical}::${d}`)
    );
    if (selectedDups.length === 0) {
      refresh("Marca al menos una etiqueta para unificar.");
      return;
    }
    const dupSet = new Set(selectedDups.map((d) => d.toLowerCase()));
    if (aiTagMode === "synonyms") {
      const targetTag = tags.find((t) => t.name.toLowerCase() === canonical.toLowerCase());
      const mergedSyns = Array.from(
        new Set([
          ...(targetTag?.synonyms || []),
          ...selectedDups.map((d) => d.trim().toLowerCase()),
        ])
      )
        .filter((s) => s !== canonical.toLowerCase())
        .slice(0, 25);
      saveLocalTags(
        tags
          .filter((t) => !dupSet.has(t.name.toLowerCase()))
          .map((t) =>
            t.name.toLowerCase() === canonical.toLowerCase()
              ? { ...t, synonyms: mergedSyns }
              : t
          )
      );
    } else {
      saveLocalTags(tags.filter((t) => !dupSet.has(t.name.toLowerCase())));
    }
    const updatedPlaces = places.map((p) => {
      const curr = p.tags || [];
      if (!curr.some((tg) => dupSet.has(tg.toLowerCase()))) return p;
      const seen = new Set<string>();
      const merged: string[] = [];
      for (const tg of curr) {
        const val = dupSet.has(tg.toLowerCase()) ? canonical : tg;
        const key = val.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(val);
        }
      }
      return { ...p, tags: merged };
    });
    saveLocalPlaces(updatedPlaces);
    setAiTagGroups((prev) => prev.filter((g) => g.canonical !== canonical));
    refresh(
      aiTagMode === "synonyms"
        ? `Sinónimos guardados y unificados en #${canonical}.`
        : `Etiquetas unificadas en #${canonical}.`
    );
  }

  function handleSaveGoogleLimit() {
    const saved = saveLocalGooglePlacesLimit(Number(googleLimitInput));
    setGoogleLimitInput(String(saved));
    refresh(`Límite mensual de Google Places guardado (${saved}).`);
  }

  function handleResetGoogleUsage() {
    resetLocalGooglePlacesUsage();
    refresh("Contador mensual de Google Places reiniciado.");
  }

  function handleSaveGoogleKey(e: React.FormEvent) {
    e.preventDefault();
    const clean = googleKeyInput.trim();
    if (!clean) return;
    saveLocalGooglePlacesKey(clean);
    setSavedGoogleKeyMask(maskLocalGooglePlacesKey(clean));
    setGoogleKeyInput("");
    refresh("Clave de Google Places API guardada en SQLite local.");
  }

  function handleClearGoogleKey() {
    clearLocalGooglePlacesKey();
    setSavedGoogleKeyMask(null);
    setGoogleKeyInput("");
    refresh("Clave de Google Places API eliminada.");
  }

  async function handleTestGoogleKey() {
    if (testingGoogleKey) return;
    setTestingGoogleKey(true);
    const res = await testLocalGooglePlacesKey(googleKeyInput.trim() || undefined);
    setTestingGoogleKey(false);
    if (res.ok) {
      refresh(`✓ Google Places API (New) conectada (${res.latencyMs} ms).`);
    } else {
      refresh(`Error: ${res.error || "No se pudo conectar"}`);
    }
  }

  const places = useMemo(() => getLocalPlaces(), [tick]);
  const trash = useMemo(() => getLocalTrash(), [tick]);
  const occasions = useMemo(() => getLocalOccasions(), [tick]);
  const tags = useMemo(() => getLocalTags(), [tick]);
  const lists = useMemo(() => getLocalLists(), [tick]);

  const dataHealth = useMemo(() => {
    const noCoords: PlaceWithDetails[] = [];
    const noOccasions: PlaceWithDetails[] = [];
    const noTags: PlaceWithDetails[] = [];
    const noMapsUrl: PlaceWithDetails[] = [];
    const duplicates: Array<{ a: PlaceWithDetails; b: PlaceWithDetails; reason: string }> = [];

    const norm = (s: string | null | undefined) =>
      (s ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();

    for (const p of places) {
      const hasCoords =
        typeof p.latitude === "number" &&
        typeof p.longitude === "number" &&
        Number.isFinite(p.latitude) &&
        Number.isFinite(p.longitude) &&
        !(p.latitude === 0 && p.longitude === 0);
      if (!hasCoords) noCoords.push(p);
      if (!p.occasions || p.occasions.length === 0) noOccasions.push(p);
      if (!p.tags || p.tags.length === 0) noTags.push(p);
      if (!p.googleMapsUrl || !p.googleMapsUrl.trim()) noMapsUrl.push(p);
    }

    for (let i = 0; i < places.length; i++) {
      for (let j = i + 1; j < places.length; j++) {
        const a = places[i];
        const b = places[j];
        const sameName = norm(a.name) && norm(a.name) === norm(b.name);
        let close = false;
        if (
          typeof a.latitude === "number" &&
          typeof a.longitude === "number" &&
          typeof b.latitude === "number" &&
          typeof b.longitude === "number" &&
          !(a.latitude === 0 && a.longitude === 0) &&
          !(b.latitude === 0 && b.longitude === 0)
        ) {
          const dLat = (b.latitude - a.latitude) * 111_320;
          const dLng =
            (b.longitude - a.longitude) *
            111_320 *
            Math.cos(((a.latitude + b.latitude) / 2) * (Math.PI / 180));
          close = Math.hypot(dLat, dLng) < 50;
        }
        if (sameName || close) {
          duplicates.push({
            a,
            b,
            reason: sameName && close ? "Mismo nombre y < 50 m" : sameName ? "Mismo nombre" : "< 50 m",
          });
        }
      }
    }

    return { noCoords, noOccasions, noTags, noMapsUrl, duplicates };
  }, [places]);

  const occasionNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of occasions) map.set(o.id, o.name);
    return map;
  }, [occasions]);

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of places) {
      for (const t of p.tags || []) {
        const key = t.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return counts;
  }, [places]);

  const occasionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of places) {
      for (const occId of p.occasions || []) {
        counts.set(occId, (counts.get(occId) || 0) + 1);
      }
    }
    return counts;
  }, [places]);

  const incompleteCount = useMemo(
    () =>
      places.filter(
        (p) =>
          !p.priceRange ||
          p.priceRange === "???" ||
          !(p.notes || "").trim() ||
          (p.tags || []).length === 0
      ).length,
    [places]
  );

  const filteredPlaces = useMemo(() => {
    const q = search.trim().toLowerCase();
    return places.filter((p) => {
      if (onlyIncomplete) {
        const missingPrice = !p.priceRange || p.priceRange === "???";
        const missingNotes = !(p.notes || "").trim();
        const missingTags = (p.tags || []).length === 0;
        if (!missingPrice && !missingNotes && !missingTags) return false;
      }
      if (!q) return true;
      const occNames = (p.occasions || []).map((id) => occasionNameById.get(id) || id);
      const hay = [
        p.name,
        p.city,
        p.country,
        p.address,
        p.privateNotes,
        ...(p.tags || []),
        ...occNames,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [places, search, onlyIncomplete, occasionNameById]);

  const filteredLocalTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return tags;
    return tags.filter(
      (tg) =>
        tg.name.toLowerCase().includes(q) ||
        (tg.synonyms || []).some((s) => s.toLowerCase().includes(q))
    );
  }, [tags, tagSearch]);

  function refresh(msg?: string) {
    setTick((t) => t + 1);
    onDataChanged();
    if (msg) {
      setNotice(msg);
      setTimeout(() => setNotice(null), 2800);
    }
  }

  function handleDeletePlace(id: string, name: string) {
    if (!confirm(`¿Mover «${name}» a la papelera?`)) return;
    const target = places.find((p) => p.id === id);
    if (target) {
      saveLocalTrash([{ ...target, deletedAt: new Date().toISOString() }, ...trash]);
    }
    saveLocalPlaces(places.filter((p) => p.id !== id));
    setSelectedIds((prev) => {
      const copy = new Set(prev);
      copy.delete(id);
      return copy;
    });
    refresh("Sitio movido a la papelera.");
  }

  function handleDeleteSelected() {
    if (selectedIds.size === 0) return;
    if (!confirm(`¿Mover los ${selectedIds.size} sitios seleccionados a la papelera?`)) return;
    const nowIso = new Date().toISOString();
    const removed = places
      .filter((p) => selectedIds.has(p.id))
      .map((p) => ({ ...p, deletedAt: nowIso }));
    if (removed.length > 0) {
      saveLocalTrash([...removed, ...trash]);
    }
    saveLocalPlaces(places.filter((p) => !selectedIds.has(p.id)));
    setSelectedIds(new Set());
    refresh("Sitios movidos a la papelera.");
  }

  function handleRestoreTrashItem(id: string) {
    const item = trash.find((t) => t.id === id);
    if (!item) return;
    const { deletedAt: _ignored, ...rest } = item;
    void _ignored;
    saveLocalPlaces([{ ...rest, deletedAt: null } as PlaceWithDetails, ...places]);
    saveLocalTrash(trash.filter((t) => t.id !== id));
    refresh(`«${item.name}» restaurado.`);
  }

  function handleDeleteTrashForever(id: string, name: string) {
    if (!confirm(`¿Eliminar definitivamente «${name}»?`)) return;
    saveLocalTrash(trash.filter((t) => t.id !== id));
    refresh("Sitio eliminado definitivamente.");
  }

  function handleEmptyTrash() {
    if (trash.length === 0) return;
    if (!confirm(`¿Vaciar la papelera (${trash.length} sitios)? Esta acción no se puede deshacer.`)) return;
    saveLocalTrash([]);
    refresh("Papelera vaciada.");
  }

  async function handleImportJsonFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray((parsed as { places?: unknown[] }).places)
          ? (parsed as { places: unknown[] }).places
          : null;
      if (!list) {
        refresh("El archivo JSON no contiene un listado de sitios válido.");
        return;
      }
      const existingKeys = new Set(
        places.map((p) => `${(p.name || "").trim().toLowerCase()}|${(p.city || "").trim().toLowerCase()}`)
      );
      const nextPlaces = [...places];
      const dishesMap = { ...getLocalDishesMap() };
      const importedIds: string[] = [];
      let added = 0;
      const nowIso = new Date().toISOString();
      for (const entry of list) {
        if (!entry || typeof entry !== "object") continue;
        const obj = entry as Record<string, unknown>;
        const name = typeof obj.name === "string" ? obj.name.trim() : "";
        if (!name) continue;
        const city = typeof obj.city === "string" ? obj.city.trim() : "";
        const key = `${name.toLowerCase()}|${city.toLowerCase()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        const rawLat = obj.latitude;
        const rawLng = obj.longitude;
        const lat =
          rawLat !== null && rawLat !== undefined && rawLat !== ""
            ? Number(rawLat)
            : NaN;
        const lng =
          rawLng !== null && rawLng !== undefined && rawLng !== ""
            ? Number(rawLng)
            : NaN;
        const placeId = newLocalId();
        const rawDishes = Array.isArray(obj.dishes) ? obj.dishes : [];
        const dishRecords = rawDishes
          .map((d) => {
            const dName = (typeof d === "string" ? d : (d as { name?: string })?.name || "").trim();
            const votesCount =
              typeof d === "string" ? 1 : Math.max(1, Number((d as { votesCount?: number })?.votesCount || 1));
            if (!dName) return null;
            return {
              id: newLocalId(),
              placeId,
              name: dName,
              createdById: "local-user",
              authorName: "Yo (Local)",
              createdAt: nowIso,
              votesCount,
              votedByMe: true,
            };
          })
          .filter((d): d is NonNullable<typeof d> => Boolean(d));
        if (dishRecords.length > 0) {
          dishesMap[placeId] = dishRecords;
        }

        const generalNote =
          typeof obj.notes === "string"
            ? obj.notes
            : typeof obj.note === "string"
              ? obj.note
              : null;
        const privateNote =
          typeof obj.privateNotes === "string" ? obj.privateNotes : null;

        nextPlaces.unshift({
          id: placeId,
          name,
          city,
          country: typeof obj.country === "string" ? obj.country : "",
          address: typeof obj.address === "string" ? obj.address : null,
          latitude: Number.isFinite(lat) ? lat : 0,
          longitude: Number.isFinite(lng) ? lng : 0,
          priceRange: typeof obj.priceRange === "string" ? obj.priceRange : "???",
          googleMapsUrl: typeof obj.googleMapsUrl === "string" ? obj.googleMapsUrl : "",
          googlePlaceId: null,
          occasions: Array.isArray(obj.occasions) ? obj.occasions.map(String) : [],
          tags: Array.isArray(obj.tags) ? obj.tags.map(String) : [],
          notes: generalNote,
          isClosed: Boolean(obj.isClosed),
          extraLocations: Array.isArray(obj.extraLocations) ? obj.extraLocations : [],
          createdById: "local-user",
          createdByName: "Yo (Local)",
          createdByUsername: "local",
          groupId: null,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
          personalStatus:
            obj.personalStatus === "visited" || obj.personalStatus === "pending"
              ? obj.personalStatus
              : "pending",
          rating: typeof obj.rating === "number" ? obj.rating : null,
          isFavorite: Boolean(obj.isFavorite),
          privateNotes: privateNote,
          dishes: dishRecords.map((d) => ({
            id: d.id,
            name: d.name,
            normalizedName: d.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(),
            votesCount: d.votesCount,
          })),
          commentsCount: 0,
          canEdit: true,
          canDelete: true,
        } as unknown as PlaceWithDetails);
        importedIds.push(placeId);
        added++;
      }
      saveLocalDishesMap(dishesMap);
      saveLocalPlaces(nextPlaces);

      // Restaurar metadatos completos si es un backup v3 (occasions, tags, lists, savedFilters, quickNotes)
      const rootObj =
        parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : null;

      // 1. Registrar etiquetas nuevas (tanto del array `tags` de v3 como las usadas en sitios)
      const currentTags = getLocalTags();
      const tagByLower = new Map(currentTags.map((t) => [t.name.toLowerCase(), t]));
      let tagsChanged = false;
      if (rootObj && Array.isArray(rootObj.tags)) {
        for (const rawTag of rootObj.tags) {
          if (!rawTag || typeof rawTag !== "object") continue;
          const rt = rawTag as { id?: unknown; name?: unknown; synonyms?: unknown };
          const tName = typeof rt.name === "string" ? rt.name.trim() : "";
          if (!tName) continue;
          const key = tName.toLowerCase();
          const syns = Array.isArray(rt.synonyms)
            ? rt.synonyms.map((s) => String(s).trim()).filter(Boolean)
            : [];
          const existingTag = tagByLower.get(key);
          if (!existingTag) {
            const addedTag = {
              id: typeof rt.id === "string" && rt.id.trim() ? rt.id.trim() : newLocalId(),
              name: tName,
              ...(syns.length > 0 ? { synonyms: syns } : {}),
            };
            currentTags.push(addedTag);
            tagByLower.set(key, addedTag);
            tagsChanged = true;
          } else if (syns.length > 0) {
            const mergedSyns = Array.from(new Set([...(existingTag.synonyms ?? []), ...syns]));
            if (mergedSyns.length !== (existingTag.synonyms ?? []).length) {
              existingTag.synonyms = mergedSyns;
              tagsChanged = true;
            }
          }
        }
      }
      for (const p of nextPlaces) {
        for (const tName of p.tags || []) {
          const clean = String(tName).trim();
          if (clean && !tagByLower.has(clean.toLowerCase())) {
            const addedTag = { id: newLocalId(), name: clean };
            currentTags.push(addedTag);
            tagByLower.set(clean.toLowerCase(), addedTag);
            tagsChanged = true;
          }
        }
      }
      if (tagsChanged) saveLocalTags(currentTags);

      // 2. Restaurar ocasiones personalizadas de v3
      if (rootObj && Array.isArray(rootObj.occasions)) {
        const currentOccs = getLocalOccasions();
        const occIds = new Set(currentOccs.map((o) => o.id));
        let occsChanged = false;
        for (const rawOcc of rootObj.occasions) {
          if (!rawOcc || typeof rawOcc !== "object") continue;
          const ro = rawOcc as { id?: unknown; name?: unknown; icon?: unknown };
          const id = typeof ro.id === "string" ? ro.id.trim() : "";
          const oName = typeof ro.name === "string" ? ro.name.trim() : "";
          if (!id || !oName || occIds.has(id)) continue;
          currentOccs.push({
            id,
            name: oName,
            icon: typeof ro.icon === "string" && ro.icon.trim() ? ro.icon.trim() : "restaurant",
          });
          occIds.add(id);
          occsChanged = true;
        }
        if (occsChanged) saveLocalOccasions(currentOccs);
      }

      // 3. Construir mapa oldPlaceId -> placeId actual para remapear listas de v3
      const placeIdMap = new Map<string, string>();
      const byNameCity = new Map(
        nextPlaces.map((p) => [`${p.name.trim().toLowerCase()}::${(p.city || "").trim().toLowerCase()}`, p.id])
      );
      for (const rawItem of list) {
        if (!rawItem || typeof rawItem !== "object") continue;
        const obj = rawItem as Record<string, unknown>;
        const oldId = typeof obj.id === "string" ? obj.id.trim() : "";
        const pName = typeof obj.name === "string" ? obj.name.trim() : "";
        const pCity = typeof obj.city === "string" ? obj.city.trim() : "";
        if (oldId && pName) {
          const resolvedId = byNameCity.get(`${pName.toLowerCase()}::${pCity.toLowerCase()}`);
          if (resolvedId) placeIdMap.set(oldId, resolvedId);
        }
      }

      // 4. Restaurar listas de v3
      if (rootObj && Array.isArray(rootObj.lists) && rootObj.lists.length > 0) {
        const currentLists = getLocalLists();
        const existingListNames = new Set(currentLists.map((l) => l.name.trim().toLowerCase()));
        let listsChanged = false;
        for (const rawL of rootObj.lists) {
          if (!rawL || typeof rawL !== "object") continue;
          const rl = rawL as Record<string, unknown>;
          const lName = typeof rl.name === "string" ? rl.name.trim() : "";
          if (!lName || existingListNames.has(lName.toLowerCase())) continue;
          const rawItems = Array.isArray(rl.items) ? rl.items : [];
          const mappedItems = rawItems
            .map((it, idx) => {
              if (!it || typeof it !== "object") return null;
              const o = it as Record<string, unknown>;
              const oldPid = typeof o.placeId === "string" ? o.placeId : "";
              const mappedPid = placeIdMap.get(oldPid) || (nextPlaces.some((p) => p.id === oldPid) ? oldPid : "");
              if (!mappedPid) return null;
              return {
                placeId: mappedPid,
                position: typeof o.position === "number" ? o.position : idx,
                dayLabel: typeof o.dayLabel === "string" ? o.dayLabel : null,
                stopNote: typeof o.stopNote === "string" ? o.stopNote : null,
                addedAt: typeof o.addedAt === "string" ? o.addedAt : new Date().toISOString(),
              };
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x));
          const mappedPlaceIds = Array.from(
            new Set([
              ...mappedItems.map((i) => i.placeId),
              ...(Array.isArray(rl.placeIds)
                ? rl.placeIds
                    .map((pid) => {
                      const s = String(pid);
                      return placeIdMap.get(s) || (nextPlaces.some((p) => p.id === s) ? s : "");
                    })
                    .filter(Boolean)
                : []),
            ])
          );
          currentLists.push({
            id: newLocalId(),
            groupId: null,
            name: lName.slice(0, 80),
            description: typeof rl.description === "string" ? rl.description : null,
            icon: typeof rl.icon === "string" && rl.icon.trim() ? rl.icon.trim() : "bookmark",
            isPublic: false,
            shareSlug: null,
            isAuto: Boolean(rl.isAuto),
            filterCriteria: (rl.filterCriteria as typeof currentLists[number]["filterCriteria"]) ?? null,
            placesCount: mappedPlaceIds.length,
            placeIds: mappedPlaceIds,
            canManage: true,
            createdAt: new Date(),
            updatedAt: new Date(),
            items: mappedItems,
          });
          existingListNames.add(lName.toLowerCase());
          listsChanged = true;
        }
        if (listsChanged) saveLocalLists(currentLists);
      }

      // 5. Restaurar filtros guardados de v3
      if (rootObj && Array.isArray(rootObj.savedFilters) && rootObj.savedFilters.length > 0) {
        const currentFilters = getLocalSavedFilters();
        const existingFilterNames = new Set(currentFilters.map((f) => f.name.trim().toLowerCase()));
        let filtersChanged = false;
        for (const rawF of rootObj.savedFilters) {
          if (!rawF || typeof rawF !== "object") continue;
          const rf = rawF as { name?: unknown; criteria?: unknown };
          const fName = typeof rf.name === "string" ? rf.name.trim() : "";
          if (!fName || existingFilterNames.has(fName.toLowerCase()) || !rf.criteria || typeof rf.criteria !== "object") {
            continue;
          }
          currentFilters.push({
            id: newLocalId(),
            name: fName.slice(0, 60),
            criteria: rf.criteria as typeof currentFilters[number]["criteria"],
            createdAt: new Date(),
          });
          existingFilterNames.add(fName.toLowerCase());
          filtersChanged = true;
        }
        if (filtersChanged) saveLocalSavedFilters(currentFilters);
      }

      // 6. Restaurar apuntes rápidos de v3
      if (rootObj && Array.isArray(rootObj.quickNotes) && rootObj.quickNotes.length > 0) {
        const currentNotes = getLocalQuickNotes();
        const existingTexts = new Set(currentNotes.map((n) => n.text.trim().toLowerCase()));
        let notesChanged = false;
        const nowIsoNote = new Date().toISOString();
        for (const rawN of rootObj.quickNotes) {
          if (!rawN || typeof rawN !== "object") continue;
          const rn = rawN as { text?: unknown };
          const nText = typeof rn.text === "string" ? rn.text.trim() : "";
          if (!nText || existingTexts.has(nText.toLowerCase())) continue;
          currentNotes.push({
            id: newLocalId(),
            text: nText.slice(0, 500),
            groupId: null,
            createdAt: nowIsoNote,
            updatedAt: nowIsoNote,
          });
          existingTexts.add(nText.toLowerCase());
          notesChanged = true;
        }
        if (notesChanged) saveLocalQuickNotes(currentNotes);
      }

      // Si es un archivo .gastromap con título, crear automáticamente la lista local
      if (
        rootObj &&
        typeof rootObj.title === "string" &&
        importedIds.length > 0
      ) {
        const title = String((parsed as { title: string }).title).trim().slice(0, 80);
        if (title) {
          const currentLists = getLocalLists();
          currentLists.unshift({
            id: newLocalId(),
            groupId: null,
            name: title,
            description:
              typeof (parsed as { description?: unknown }).description === "string"
                ? (parsed as { description: string }).description
                : null,
            icon: "bookmark",
            isPublic: false,
            shareSlug: null,
            isAuto: false,
            filterCriteria: null,
            placesCount: importedIds.length,
            placeIds: importedIds,
            canManage: true,
            createdAt: new Date(),
            updatedAt: new Date(),
            items: importedIds.map((pid, idx) => ({
              placeId: pid,
              position: idx,
              dayLabel: null,
              stopNote: null,
              addedAt: new Date().toISOString(),
            })),
          });
          saveLocalLists(currentLists);
        }
      }

      refresh(added > 0 ? `Importados ${added} sitios nuevos desde JSON/.gastromap.` : "No había sitios nuevos por importar.");
    } catch {
      refresh("No se pudo leer el archivo JSON.");
    }
  }

  function handleAddOccasion(e: React.FormEvent) {
    e.preventDefault();
    const name = newOccName.trim();
    if (!name) return;
    const icon = newOccIcon.trim() || "restaurant";
    saveLocalOccasions([...occasions, { id: newLocalId(), name, icon }]);
    setNewOccName("");
    refresh("Categoría añadida.");
  }

  function handleDeleteOccasion(id: string) {
    const used = occasionCounts.get(id) || 0;
    if (
      used > 0 &&
      !confirm(`Esta categoría se usa en ${used} sitio(s). ¿Eliminarla igualmente?`)
    ) {
      return;
    }
    saveLocalOccasions(occasions.filter((o) => o.id !== id));
    if (used > 0) {
      saveLocalPlaces(
        places.map((p) => ({
          ...p,
          occasions: (p.occasions || []).filter((occId) => occId !== id),
        }))
      );
    }
    refresh("Categoría eliminada.");
  }

  function handleCleanEmptyOccasions() {
    const next = occasions.filter((o) => (occasionCounts.get(o.id) || 0) > 0);
    const removed = occasions.length - next.length;
    saveLocalOccasions(next);
    refresh(
      removed > 0 ? `Eliminadas ${removed} categorías vacías.` : "No había categorías vacías."
    );
  }

  function handleMergeOccasions(e: React.FormEvent) {
    e.preventDefault();
    if (!mergeOccSource || !mergeOccTarget || mergeOccSource === mergeOccTarget) {
      refresh("Elige dos categorías distintas para fusionar.");
      return;
    }
    const sourceName = occasionNameById.get(mergeOccSource) || mergeOccSource;
    const targetName = occasionNameById.get(mergeOccTarget) || mergeOccTarget;
    if (!confirm(`¿Fusionar «${sourceName}» dentro de «${targetName}»?`)) return;

    const updatedPlaces = places.map((p) => {
      const curr = p.occasions || [];
      if (!curr.includes(mergeOccSource)) return p;
      const merged = Array.from(
        new Set(curr.map((id) => (id === mergeOccSource ? mergeOccTarget : id)))
      );
      return { ...p, occasions: merged };
    });
    saveLocalPlaces(updatedPlaces);
    saveLocalOccasions(occasions.filter((o) => o.id !== mergeOccSource));
    setMergeOccSource("");
    setMergeOccTarget("");
    refresh(`Categoría «${sourceName}» fusionada en «${targetName}».`);
  }

  function handleAddTag(e: React.FormEvent) {
    e.preventDefault();
    const name = newTagName.trim().replace(/^#+/, "").toLowerCase();
    if (!name) return;
    if (tags.some((t) => t.name.toLowerCase() === name)) {
      refresh("Esa etiqueta ya existe.");
      return;
    }
    saveLocalTags([...tags, { id: newLocalId(), name }]);
    setNewTagName("");
    refresh("Etiqueta añadida.");
  }

  function handleDeleteTag(id: string, name: string) {
    const used = tagCounts.get(name.toLowerCase()) || 0;
    if (
      used > 0 &&
      !confirm(`La etiqueta #${name} se usa en ${used} sitio(s). ¿Eliminarla igualmente?`)
    ) {
      return;
    }
    saveLocalTags(tags.filter((t) => t.id !== id));
    if (used > 0) {
      const lower = name.toLowerCase();
      saveLocalPlaces(
        places.map((p) => ({
          ...p,
          tags: (p.tags || []).filter((tg) => tg.toLowerCase() !== lower),
        }))
      );
    }
    refresh("Etiqueta eliminada.");
  }

  function handleCleanEmptyTags() {
    const next = tags.filter((t) => (tagCounts.get(t.name.toLowerCase()) || 0) > 0);
    const removed = tags.length - next.length;
    saveLocalTags(next);
    refresh(removed > 0 ? `Eliminadas ${removed} etiquetas vacías.` : "No había etiquetas vacías.");
  }

  function handleMergeTags(e: React.FormEvent) {
    e.preventDefault();
    if (!mergeTagSource || !mergeTagTarget || mergeTagSource === mergeTagTarget) {
      refresh("Elige dos etiquetas distintas para fusionar.");
      return;
    }
    const srcLower = mergeTagSource.toLowerCase();
    if (!confirm(`¿Fusionar #${mergeTagSource} dentro de #${mergeTagTarget}?`)) return;

    const updatedPlaces = places.map((p) => {
      const curr = p.tags || [];
      if (!curr.some((tg) => tg.toLowerCase() === srcLower)) return p;
      const seen = new Set<string>();
      const merged: string[] = [];
      for (const tg of curr) {
        const val = tg.toLowerCase() === srcLower ? mergeTagTarget : tg;
        const key = val.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(val);
        }
      }
      return { ...p, tags: merged };
    });
    saveLocalPlaces(updatedPlaces);
    saveLocalTags(tags.filter((t) => t.name.toLowerCase() !== srcLower));
    setMergeTagSource("");
    setMergeTagTarget("");
    refresh(`Etiqueta #${mergeTagSource} fusionada en #${mergeTagTarget}.`);
  }

  function handleLoadDemo() {
    const count = seedLocalDemoPlaces();
    refresh(
      count > 0
        ? `Cargados ${count} sitios de ejemplo.`
        : "Los datos de ejemplo ya estaban cargados."
    );
  }

  function handleResetAll() {
    if (
      !confirm("¿Borrar TODOS tus sitios, listas, filtros y etiquetas locales? Haz una copia antes.")
    ) {
      return;
    }
    saveLocalPlaces([]);
    saveLocalLists([]);
    saveLocalSavedFilters([]);
    saveLocalTags([]);
    saveLocalTrash([]);
    saveLocalDishesMap({});
    saveLocalQuickNotes([]);
    setSelectedIds(new Set());
    refresh("Datos locales vaciados.");
  }

  const emptyTagsCount = tags.filter((t) => (tagCounts.get(t.name.toLowerCase()) || 0) === 0).length;
  const emptyOccsCount = occasions.filter((o) => (occasionCounts.get(o.id) || 0) === 0).length;

  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5">
        <div>
          <h1 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <span className="material-symbols-outlined text-orange-600">tune</span>
            Administrar (Modo Local)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gestiona tus sitios, categorías, etiquetas y copias de seguridad guardadas en este móvil.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigateAndroidRoute("/")}
          className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-orange-400 transition cursor-pointer"
        >
          ← Volver al mapa
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center">
          <div className="text-lg font-black text-slate-900 dark:text-white">{places.length}</div>
          <div className="text-[11px] font-semibold text-slate-500">Sitios</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center">
          <div className="text-lg font-black text-slate-900 dark:text-white">{lists.length}</div>
          <div className="text-[11px] font-semibold text-slate-500">Listas</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-center">
          <div className="text-lg font-black text-slate-900 dark:text-white">{tags.length}</div>
          <div className="text-[11px] font-semibold text-slate-500">Etiquetas</div>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "places", label: "Sitios", icon: "place" },
            { id: "taxonomy", label: "Categorías y etiquetas", icon: "label" },
            { id: "health", label: `Salud${trash.length > 0 ? ` (${trash.length})` : ""}`, icon: "health_and_safety" },
            { id: "ai", label: "APIs e IA", icon: "auto_awesome" },
            { id: "data", label: "Datos y backup", icon: "cloud_upload" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
              tab === item.id
                ? "bg-orange-600 text-white"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            }`}
          >
            <span className="material-symbols-outlined text-sm leading-none">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {tab === "places" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, ciudad, dirección, categoría o etiqueta…"
              className="flex-1 min-w-[200px] px-3.5 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => setOnlyIncomplete((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl border text-xs font-bold transition cursor-pointer ${
                onlyIncomplete
                  ? "bg-amber-500/15 border-amber-500/60 text-amber-800 dark:text-amber-300"
                  : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              }`}
            >
              <span className="material-symbols-outlined text-sm leading-none">
                assignment_late
              </span>
              <span>Incompletos ({incompleteCount})</span>
            </button>
            {selectedIds.size > 0 && aiEnabled && (
              <button
                type="button"
                onClick={() => setShowBulkAiAudit(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm leading-none">
                  auto_awesome
                </span>
                <span>Auditar IA ({selectedIds.size})</span>
              </button>
            )}
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="px-3.5 py-2 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Eliminar ({selectedIds.size})
              </button>
            )}
          </div>

          {filteredPlaces.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No hay sitios que coincidan.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPlaces.map((p) => {
                const occNames = (p.occasions || []).map((id) => occasionNameById.get(id) || id);
                const locText = [p.address, p.city, p.country].filter(Boolean).join(" · ");
                const hasCoords = p.latitude != null && p.longitude != null;
                const rating = p.rating;
                const isFav = Boolean(p.isFavorite);
                const status = p.personalStatus;

                return (
                  <div key={p.id} className="py-3 flex items-start justify-between gap-3">
                    <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={selectedIds.has(p.id)}
                        onChange={(e) => {
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(p.id);
                            else next.delete(p.id);
                            return next;
                          });
                        }}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {p.name}
                          </span>
                          {p.priceRange && (
                            <span className="px-1.5 py-0.5 rounded-md bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 text-[10px] font-bold">
                              {p.priceRange}
                            </span>
                          )}
                          {isFav && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              Favorito
                            </span>
                          )}
                          {status === "visited" && (
                            <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                              Visitado
                            </span>
                          )}
                          {status === "pending" && (
                            <span className="px-1.5 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                              Pendiente
                            </span>
                          )}
                          {typeof rating === "number" && rating > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold">
                              ★ {rating}/10
                            </span>
                          )}
                        </div>

                        {locText && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {locText}
                          </div>
                        )}

                        {p.privateNotes && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 italic line-clamp-2">
                            “{p.privateNotes}”
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {occNames.map((n) => (
                            <span
                              key={n}
                              className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                            >
                              {n}
                            </span>
                          ))}
                          {(p.tags || []).map((tg) => (
                            <span
                              key={tg}
                              className="text-[10px] font-semibold text-orange-600 dark:text-orange-400"
                            >
                              #{tg}
                            </span>
                          ))}
                          {!hasCoords && (
                            <span className="px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-[10px] font-bold">
                              Sin coordenadas
                            </span>
                          )}
                        </div>
                      </div>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigateAndroidRoute(`/?focus=${encodeURIComponent(p.id)}`)}
                        className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Ver / Editar en mapa"
                        aria-label="Ver / Editar en mapa"
                      >
                        <span className="material-symbols-outlined text-[18px] leading-none">edit_location_alt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlace(p.id, p.name)}
                        className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="Mover a la papelera"
                        aria-label="Mover a la papelera"
                      >
                        <span className="material-symbols-outlined text-[18px] leading-none">delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "taxonomy" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Categorías */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Categorías / Planes ({occasions.length})
              </h2>
              <button
                type="button"
                onClick={handleCleanEmptyOccasions}
                className="text-[11px] font-bold text-orange-600 hover:underline cursor-pointer"
              >
                Limpiar vacías {emptyOccsCount > 0 ? `(${emptyOccsCount})` : ""}
              </button>
            </div>
            <form onSubmit={handleAddOccasion} className="space-y-2">
              <input
                type="text"
                value={newOccName}
                onChange={(e) => setNewOccName(e.target.value)}
                placeholder="Nueva categoría"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <CustomSelect
                    value={newOccIcon}
                    onChange={setNewOccIcon}
                    options={LOCAL_OCCASION_ICONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                      icon: (
                        <span className="material-symbols-outlined text-[16px] text-orange-600 leading-none">
                          {opt.icon}
                        </span>
                      ),
                    }))}
                    ariaLabel="Icono de la categoría"
                    className="w-full"
                    buttonClassName="w-full justify-between !py-2 !px-3 !rounded-xl !text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Añadir
                </button>
              </div>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {occasions.map((o) => {
                const count = occasionCounts.get(o.id) || 0;
                return (
                  <span
                    key={o.id}
                    className={`inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full text-xs font-semibold ${
                      count === 0
                        ? "bg-slate-100/60 dark:bg-slate-800/50 text-slate-400"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    <span>
                      {o.name} <span className="opacity-65">({count})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteOccasion(o.id)}
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center text-base leading-none text-rose-500 hover:bg-rose-100/80 dark:hover:bg-rose-900/50 hover:text-rose-700 cursor-pointer"
                      aria-label={`Eliminar ${o.name}`}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
            {occasions.length >= 2 && (
              <form
                onSubmit={handleMergeOccasions}
                className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2"
              >
                <div className="text-[11px] font-bold text-slate-500">Fusionar categorías</div>
                <div className="flex flex-col gap-2">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                      Origen (se eliminará)
                    </span>
                    <CustomSelect
                      value={mergeOccSource}
                      onChange={setMergeOccSource}
                      options={[
                        { value: "", label: "Selecciona origen…" },
                        ...occasions.map((o) => ({
                          value: o.id,
                          label: `${o.name} (${occasionCounts.get(o.id) || 0})`,
                        })),
                      ]}
                      ariaLabel="Categoría origen"
                      className="w-full"
                      buttonClassName="w-full justify-between !py-2 !px-3 !rounded-xl !text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                      Destino (se conservará)
                    </span>
                    <CustomSelect
                      value={mergeOccTarget}
                      onChange={setMergeOccTarget}
                      options={[
                        { value: "", label: "Selecciona destino…" },
                        ...occasions.map((o) => ({
                          value: o.id,
                          label: `${o.name} (${occasionCounts.get(o.id) || 0})`,
                        })),
                      ]}
                      ariaLabel="Categoría destino"
                      className="w-full"
                      buttonClassName="w-full justify-between !py-2 !px-3 !rounded-xl !text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full sm:w-auto self-end px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Fusionar
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Etiquetas */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Etiquetas ({tags.length})
              </h2>
              <button
                type="button"
                onClick={handleCleanEmptyTags}
                className="text-[11px] font-bold text-orange-600 hover:underline cursor-pointer"
              >
                Limpiar vacías {emptyTagsCount > 0 ? `(${emptyTagsCount})` : ""}
              </button>
            </div>
            <form onSubmit={handleAddTag} className="flex gap-2">
              <input
                type="text"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="Nueva etiqueta"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold cursor-pointer"
              >
                Añadir
              </button>
            </form>
            <input
              type="search"
              value={tagSearch}
              onChange={(e) => setTagSearch(e.target.value)}
              placeholder="Buscar etiqueta o sinónimo…"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <div className="flex flex-wrap gap-2">
              {filteredLocalTags.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {tags.length === 0 ? "Aún no hay etiquetas." : "Sin resultados."}
                </p>
              ) : (
                filteredLocalTags.map((tg) => {
                  const count = tagCounts.get(tg.name.toLowerCase()) || 0;
                  return (
                    <span
                      key={tg.id}
                      className={`inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full text-xs font-semibold ${
                        count === 0
                          ? "bg-orange-50/50 dark:bg-orange-950/20 text-orange-400"
                          : "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300"
                      }`}
                    >
                      <span>
                        #{tg.name} <span className="opacity-65">({count})</span>
                        {Array.isArray(tg.synonyms) && tg.synonyms.length > 0 && (
                          <span className="ml-1 text-[11px] text-indigo-600 dark:text-indigo-300 font-bold">
                            ={tg.synonyms.length}
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingSynTagId === tg.id) {
                            setEditingSynTagId(null);
                          } else {
                            setEditingSynTagId(tg.id);
                            setSynDraft((tg.synonyms || []).join(", "));
                          }
                        }}
                        title="Sinónimos"
                        aria-label="Sinónimos"
                        className="w-7 h-7 rounded-full inline-flex items-center justify-center text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px] leading-none block">
                          translate
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTag(tg.id, tg.name)}
                        className="w-7 h-7 rounded-full inline-flex items-center justify-center text-base leading-none text-rose-500 hover:bg-rose-100/80 dark:hover:bg-rose-900/50 hover:text-rose-700 cursor-pointer"
                        aria-label={`Eliminar ${tg.name}`}
                      >
                        ×
                      </button>
                    </span>
                  );
                })
              )}
            </div>
            {editingSynTagId && (() => {
              const targetTag = tags.find((t) => t.id === editingSynTagId);
              if (!targetTag) return null;
              return (
                <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/50 space-y-2">
                  <div className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                    Sinónimos de #{targetTag.name}
                  </div>
                  <input
                    type="text"
                    value={synDraft}
                    onChange={(e) => setSynDraft(e.target.value)}
                    placeholder="galleta, galletas, pasta..."
                    className="w-full px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <div className="flex items-center justify-end gap-1.5 flex-wrap">
                    {aiEnabled && (
                      <button
                        type="button"
                        disabled={suggestingSynAi}
                        onClick={() => handleSuggestLocalSynonymsAi(targetTag.name)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <span
                          className={`material-symbols-outlined text-[13px] leading-none ${
                            suggestingSynAi ? "animate-spin" : ""
                          }`}
                        >
                          {suggestingSynAi ? "progress_activity" : "auto_awesome"}
                        </span>
                        <span>{suggestingSynAi ? "Sugiriendo…" : "Sugerir con IA"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingSynTagId(null)}
                      className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveLocalTagSynonyms(targetTag.id, targetTag.name)}
                      className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Guardar
                    </button>
                  </div>
                </div>
              );
            })()}
            {tags.length >= 2 && (
              <form
                onSubmit={handleMergeTags}
                className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-bold text-slate-500">Fusionar etiquetas</div>
                  {aiEnabled && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={aiTagLoading}
                        onClick={() => handleDetectAiLocalTags("duplicates")}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-[11px] font-bold transition cursor-pointer shrink-0"
                      >
                        <span
                          className={`material-symbols-outlined text-[14px] leading-none ${
                            aiTagLoading && aiTagMode === "duplicates" ? "animate-spin" : ""
                          }`}
                        >
                          {aiTagLoading && aiTagMode === "duplicates"
                            ? "progress_activity"
                            : "auto_awesome"}
                        </span>
                        <span>
                          {aiTagLoading && aiTagMode === "duplicates"
                            ? "Analizando…"
                            : "Detectar duplicadas"}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={aiTagLoading}
                        onClick={() => handleDetectAiLocalTags("synonyms")}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-[11px] font-bold transition cursor-pointer shrink-0"
                      >
                        <span
                          className={`material-symbols-outlined text-[14px] leading-none ${
                            aiTagLoading && aiTagMode === "synonyms" ? "animate-spin" : ""
                          }`}
                        >
                          {aiTagLoading && aiTagMode === "synonyms"
                            ? "progress_activity"
                            : "translate"}
                        </span>
                        <span>
                          {aiTagLoading && aiTagMode === "synonyms"
                            ? "Analizando…"
                            : "Detectar sinónimos"}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
                {aiTagGroups.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/50 space-y-1.5">
                    {aiTagGroups.map((g) => {
                      const selectedCount = g.duplicates.filter(
                        (d) => !uncheckedLocalDups.has(`${g.canonical}::${d}`)
                      ).length;
                      return (
                        <div
                          key={g.canonical}
                          className="flex flex-wrap items-center justify-between gap-2 px-2 py-2 rounded-lg bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/40 text-xs"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white font-bold text-[11px]">
                              #{g.canonical}
                            </span>
                            {g.duplicates.map((d) => {
                              const key = `${g.canonical}::${d}`;
                              const checked = !uncheckedLocalDups.has(key);
                              return (
                                <label
                                  key={d}
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[11px] font-bold cursor-pointer ${
                                    checked
                                      ? "bg-slate-100 dark:bg-slate-800 border-indigo-300 dark:border-indigo-700 text-slate-700 dark:text-slate-200"
                                      : "bg-transparent border-slate-200 dark:border-slate-700 text-slate-400 line-through"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setUncheckedLocalDups((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(key)) next.delete(key);
                                        else next.add(key);
                                        return next;
                                      })
                                    }
                                    className="rounded accent-indigo-600"
                                  />
                                  <span>#{d}</span>
                                </label>
                              );
                            })}
                          </div>
                          <button
                            type="button"
                            disabled={selectedCount === 0}
                            onClick={() => handleApplyLocalTagGroup(g.canonical, g.duplicates)}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            {aiTagMode === "synonyms"
                              ? `Guardar sinónimos → #${g.canonical}`
                              : `Unificar → #${g.canonical}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="flex flex-col gap-2">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                      Origen (se eliminará)
                    </span>
                    <CustomSelect
                      value={mergeTagSource}
                      onChange={setMergeTagSource}
                      options={[
                        { value: "", label: "Selecciona origen…" },
                        ...tags.map((tg) => ({
                          value: tg.name,
                          label: `#${tg.name} (${tagCounts.get(tg.name.toLowerCase()) || 0})`,
                        })),
                      ]}
                      ariaLabel="Etiqueta origen"
                      className="w-full"
                      buttonClassName="w-full justify-between !py-2 !px-3 !rounded-xl !text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                      Destino (se conservará)
                    </span>
                    <CustomSelect
                      value={mergeTagTarget}
                      onChange={setMergeTagTarget}
                      options={[
                        { value: "", label: "Selecciona destino…" },
                        ...tags.map((tg) => ({
                          value: tg.name,
                          label: `#${tg.name} (${tagCounts.get(tg.name.toLowerCase()) || 0})`,
                        })),
                      ]}
                      ariaLabel="Etiqueta destino"
                      className="w-full"
                      buttonClassName="w-full justify-between !py-2 !px-3 !rounded-xl !text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full sm:w-auto self-end px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Fusionar
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === "health" && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base text-orange-600 leading-none">health_and_safety</span>
              <span>Salud de datos</span>
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-center">
                <div className="text-base font-black text-rose-600">{dataHealth.noCoords.length}</div>
                <div className="text-[10px] font-semibold text-slate-500">Sin coords</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-center">
                <div className="text-base font-black text-amber-600">{dataHealth.noOccasions.length}</div>
                <div className="text-[10px] font-semibold text-slate-500">Sin categoría</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-center">
                <div className="text-base font-black text-orange-600">{dataHealth.noTags.length}</div>
                <div className="text-[10px] font-semibold text-slate-500">Sin etiqueta</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-center">
                <div className="text-base font-black text-sky-600">{dataHealth.noMapsUrl.length}</div>
                <div className="text-[10px] font-semibold text-slate-500">Sin enlace</div>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 text-center col-span-2 sm:col-span-1">
                <div className="text-base font-black text-indigo-600">{dataHealth.duplicates.length}</div>
                <div className="text-[10px] font-semibold text-slate-500">Duplicados</div>
              </div>
            </div>

            {dataHealth.duplicates.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-500">Posibles duplicados</div>
                {dataHealth.duplicates.map((dup, i) => (
                  <div
                    key={`${dup.a.id}-${dup.b.id}-${i}`}
                    className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30"
                  >
                    <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                      {dup.a.name} ↔ {dup.b.name}
                    </span>
                    <span className="shrink-0 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                      {dup.reason}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {dataHealth.noCoords.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-500">Sitios sin coordenadas</div>
                {dataHealth.noCoords.slice(0, 12).map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 text-xs py-1">
                    <span className="truncate font-semibold text-slate-800 dark:text-slate-100">{p.name}</span>
                    <button
                      type="button"
                      onClick={() => navigateAndroidRoute(`/?focus=${encodeURIComponent(p.id)}`)}
                      className="text-[11px] font-bold text-orange-600 hover:underline shrink-0 cursor-pointer"
                    >
                      Editar
                    </button>
                  </div>
                ))}
              </div>
            )}

            {dataHealth.noCoords.length === 0 &&
              dataHealth.noOccasions.length === 0 &&
              dataHealth.noTags.length === 0 &&
              dataHealth.noMapsUrl.length === 0 &&
              dataHealth.duplicates.length === 0 && (
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  ✓ Tu mapa local está limpio y sin problemas detectados.
                </p>
              )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base text-rose-500 leading-none">delete_outline</span>
                <span>Papelera ({trash.length})</span>
              </h2>
              {trash.length > 0 && (
                <button
                  type="button"
                  onClick={handleEmptyTrash}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Vaciar papelera
                </button>
              )}
            </div>
            {trash.length === 0 ? (
              <p className="text-xs text-slate-500">La papelera está vacía.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {trash.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {[item.city, new Date(item.deletedAt).toLocaleDateString()].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRestoreTrashItem(item.id)}
                        className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
                      >
                        Restaurar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTrashForever(item.id, item.name)}
                        className="p-1 rounded-full text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="Eliminar definitivamente"
                      >
                        <span className="material-symbols-outlined text-sm leading-none">delete_forever</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "ai" && (
        <div className="space-y-3">
          <AiSettingsCard />
          <form
            onSubmit={handleSaveGoogleKey}
            className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-orange-600 leading-none">pin_drop</span>
                  <span>Google Places API (New)</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Opcional. Enriquece enlaces de Maps con nombre oficial, coordenadas exactas y rango de precio.
                </p>
              </div>
              {savedGoogleKeyMask && (
                <button
                  type="button"
                  onClick={handleClearGoogleKey}
                  className="text-[11px] font-bold text-rose-500 hover:underline shrink-0 cursor-pointer"
                >
                  Eliminar
                </button>
              )}
            </div>
            <input
              type="password"
              value={googleKeyInput}
              onChange={(e) => setGoogleKeyInput(e.target.value)}
              autoComplete="off"
              placeholder={
                savedGoogleKeyMask
                  ? `Clave guardada: ${savedGoogleKeyMask}`
                  : "AIzaSy..."
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-slate-100"
            />
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                <label className="flex-1 space-y-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <span>Límite mensual local</span>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={googleLimitInput}
                    onChange={(e) => setGoogleLimitInput(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                  />
                </label>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveGoogleLimit}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Guardar límite
                  </button>
                  <button
                    type="button"
                    onClick={handleResetGoogleUsage}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Reiniciar
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="px-2.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300">
                  {googleUsage.used} / {googleUsage.limit} peticiones este mes
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  {googleUsage.cachedHits} ahorradas por caché
                </span>
              </div>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug">
                Límite gratuito oficial de Google Places (New): 1.000 peticiones/mes con precio/descripción (Enterprise) · 5.000/mes datos básicos (Pro). Se recomienda 900 para dejar margen de seguridad.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowGoogleGuide((v) => !v)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm text-orange-600 leading-none">help</span>
                  <span>¿Cómo obtener tu Google Places API Key?</span>
                </span>
                <span className="material-symbols-outlined text-sm text-slate-400 leading-none">
                  {showGoogleGuide ? "expand_less" : "expand_more"}
                </span>
              </button>
              {showGoogleGuide && (
                <div className="px-3.5 pb-3 pt-1 text-[11px] text-slate-600 dark:text-slate-300 space-y-1 border-t border-slate-100 dark:border-slate-800 leading-relaxed">
                  <p>1. Entra en Google Cloud Console y crea o elige un proyecto.</p>
                  <p>2. Activa la API <strong>Places API (New)</strong>.</p>
                  <p>3. Ve a Credenciales → Crear credenciales → Clave de API.</p>
                  <p>4. Restringe la clave solo a <strong>Places API (New)</strong> por seguridad y pégala arriba.</p>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={testingGoogleKey || (!googleKeyInput.trim() && !savedGoogleKeyMask)}
                onClick={() => void handleTestGoogleKey()}
                className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                {testingGoogleKey ? "Probando…" : "Probar clave"}
              </button>
              <button
                type="submit"
                disabled={!googleKeyInput.trim()}
                className="px-4 py-2 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                Guardar clave
              </button>
            </div>
          </form>
          <p className="px-2 text-[11px] text-slate-500 dark:text-slate-400">
            En Modo Local, tus claves API y el contador de uso de IA se guardan únicamente en la base de datos SQLite de este móvil.
          </p>
        </div>
      )}

      {tab === "data" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5 space-y-3">
          <input
            ref={importFileRef}
            type="file"
            accept=".json,.gastromap,application/json"
            onChange={(e) => void handleImportJsonFile(e)}
            className="hidden"
          />
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onExportBackup}
              className="px-4 py-2.5 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold cursor-pointer"
            >
              Exportar copia JSON
            </button>
            <button
              type="button"
              onClick={() => importFileRef.current?.click()}
              className="px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
            >
              Importar / Restaurar JSON
            </button>
            <button
              type="button"
              onClick={handleLoadDemo}
              className="px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
            >
              Cargar sitios de ejemplo
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="px-4 py-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold cursor-pointer"
            >
              Vaciar datos locales
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            En Modo Local solo se muestran las herramientas aplicables a tu dispositivo (sin usuarios, invitaciones, auditoría ni configuración de servidor).
          </p>
        </div>
      )}

      {showBulkAiAudit && (
        <BulkAiAuditModal
          isOpen={true}
          onClose={() => setShowBulkAiAudit(false)}
          places={places.filter((p) => selectedIds.has(p.id))}
          availableTags={tags.map((t) => t.name)}
          occasionsList={occasions}
          useWebSearch={aiWebSearchEnabled}
          onPlaceUpdated={() => refresh()}
        />
      )}
    </div>
  );
}
