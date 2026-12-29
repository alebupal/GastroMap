import React, { useMemo, useState } from "react";
import {
  getLocalLists,
  getLocalOccasions,
  getLocalPlaces,
  getLocalTags,
  newLocalId,
  saveLocalLists,
  saveLocalOccasions,
  saveLocalPlaces,
  saveLocalSavedFilters,
  saveLocalTags,
  saveLocalTrash,
  seedLocalDemoPlaces,
} from "./localStore";
import { navigateAndroidRoute } from "../shims/next/link";
import { AiSettingsCard } from "../../../src/components/admin/AiSettingsCard";

interface LocalAdminViewProps {
  onExportBackup: () => void;
  onDataChanged: () => void;
}

type AdminTab = "places" | "taxonomy" | "ai" | "data";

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

  const places = useMemo(() => getLocalPlaces(), [tick]);
  const occasions = useMemo(() => getLocalOccasions(), [tick]);
  const tags = useMemo(() => getLocalTags(), [tick]);
  const lists = useMemo(() => getLocalLists(), [tick]);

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

  const filteredPlaces = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return places;
    return places.filter((p) => {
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
  }, [places, search, occasionNameById]);

  function refresh(msg?: string) {
    setTick((t) => t + 1);
    onDataChanged();
    if (msg) {
      setNotice(msg);
      setTimeout(() => setNotice(null), 2800);
    }
  }

  function handleDeletePlace(id: string, name: string) {
    if (!confirm(`¿Eliminar «${name}» de tu mapa local?`)) return;
    saveLocalPlaces(places.filter((p) => p.id !== id));
    setSelectedIds((prev) => {
      const copy = new Set(prev);
      copy.delete(id);
      return copy;
    });
    refresh("Sitio eliminado.");
  }

  function handleDeleteSelected() {
    if (selectedIds.size === 0) return;
    if (!confirm(`¿Eliminar los ${selectedIds.size} sitios seleccionados?`)) return;
    saveLocalPlaces(places.filter((p) => !selectedIds.has(p.id)));
    setSelectedIds(new Set());
    refresh("Sitios seleccionados eliminados.");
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
            { id: "ai", label: "IA", icon: "auto_awesome" },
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
                    <button
                      type="button"
                      onClick={() => handleDeletePlace(p.id, p.name)}
                      className="p-1.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                      title="Eliminar"
                    >
                      <span className="material-symbols-outlined text-base leading-none">delete</span>
                    </button>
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
            <form onSubmit={handleAddOccasion} className="flex gap-2">
              <input
                type="text"
                value={newOccName}
                onChange={(e) => setNewOccName(e.target.value)}
                placeholder="Nueva categoría"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
              <input
                type="text"
                value={newOccIcon}
                onChange={(e) => setNewOccIcon(e.target.value)}
                placeholder="icono"
                className="w-20 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold cursor-pointer"
              >
                Añadir
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {occasions.map((o) => {
                const count = occasionCounts.get(o.id) || 0;
                return (
                  <span
                    key={o.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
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
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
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
                className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2"
              >
                <div className="text-[11px] font-bold text-slate-500">Fusionar categorías</div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={mergeOccSource}
                    onChange={(e) => setMergeOccSource(e.target.value)}
                    className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  >
                    <option value="">Origen…</option>
                    {occasions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({occasionCounts.get(o.id) || 0})
                      </option>
                    ))}
                  </select>
                  <select
                    value={mergeOccTarget}
                    onChange={(e) => setMergeOccTarget(e.target.value)}
                    className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  >
                    <option value="">Destino…</option>
                    {occasions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({occasionCounts.get(o.id) || 0})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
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
            <div className="flex flex-wrap gap-1.5">
              {tags.length === 0 ? (
                <p className="text-xs text-slate-500">Aún no hay etiquetas.</p>
              ) : (
                tags.map((tg) => {
                  const count = tagCounts.get(tg.name.toLowerCase()) || 0;
                  return (
                    <span
                      key={tg.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        count === 0
                          ? "bg-orange-50/50 dark:bg-orange-950/20 text-orange-400"
                          : "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300"
                      }`}
                    >
                      <span>
                        #{tg.name} <span className="opacity-65">({count})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteTag(tg.id, tg.name)}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        aria-label={`Eliminar ${tg.name}`}
                      >
                        ×
                      </button>
                    </span>
                  );
                })
              )}
            </div>
            {tags.length >= 2 && (
              <form
                onSubmit={handleMergeTags}
                className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2"
              >
                <div className="text-[11px] font-bold text-slate-500">Fusionar etiquetas</div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={mergeTagSource}
                    onChange={(e) => setMergeTagSource(e.target.value)}
                    className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  >
                    <option value="">Origen…</option>
                    {tags.map((tg) => (
                      <option key={tg.id} value={tg.name}>
                        #{tg.name} ({tagCounts.get(tg.name.toLowerCase()) || 0})
                      </option>
                    ))}
                  </select>
                  <select
                    value={mergeTagTarget}
                    onChange={(e) => setMergeTagTarget(e.target.value)}
                    className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  >
                    <option value="">Destino…</option>
                    {tags.map((tg) => (
                      <option key={tg.id} value={tg.name}>
                        #{tg.name} ({tagCounts.get(tg.name.toLowerCase()) || 0})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Fusionar
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === "ai" && (
        <div className="space-y-3">
          <AiSettingsCard />
          <p className="px-2 text-[11px] text-slate-500 dark:text-slate-400">
            En Modo Local, tu clave API y el contador de uso se guardan únicamente en la base de datos SQLite de este móvil.
          </p>
        </div>
      )}

      {tab === "data" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5 space-y-3">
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
    </div>
  );
}
