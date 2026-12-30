"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { PlaceWithDetails } from "@/lib/actions/places";
import { updatePlaceAction } from "@/lib/actions/places";
import {
  enrichPlaceDraftWithAiAction,
  type AiEnrichedPlaceDraft,
} from "@/lib/actions/ai";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";

interface BulkAiAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  places: PlaceWithDetails[];
  availableTags: string[];
  occasionsList: Array<{ id: string; name: string; icon: string }>;
  useWebSearch: boolean;
  onPlaceUpdated: (updated: PlaceWithDetails) => void;
}

interface AuditEntry {
  place: PlaceWithDetails;
  status: "pending" | "running" | "ready" | "error" | "applied" | "no_changes";
  error?: string;
  enrichment?: AiEnrichedPlaceDraft;
  addTags: string[];
  removeTags: string[];
  applyAddTags: boolean;
  applyRemoveTags: boolean;
  applyOccasions: boolean;
  applyPrice: boolean;
  applyNote: boolean;
  applyLocation: boolean;
  applyMarkClosed: boolean;
}

export function BulkAiAuditModal({
  isOpen,
  onClose,
  places,
  availableTags,
  occasionsList,
  useWebSearch,
  onPlaceUpdated,
}: BulkAiAuditModalProps) {
  const { t, locale } = useT();
  const { toast } = useToast();
  const [entries, setEntries] = useState<AuditEntry[]>(() =>
    places.map((p) => ({
      place: p,
      status: "pending",
      addTags: [],
      removeTags: [],
      applyAddTags: true,
      applyRemoveTags: true,
      applyOccasions: false,
      applyPrice: false,
      applyNote: false,
      applyLocation: false,
      applyMarkClosed: false,
    }))
  );
  const [running, setRunning] = useState(false);
  const [applyingAll, setApplyingAll] = useState(false);
  const [progress, setProgress] = useState(0);
  const sheet = useSwipeToClose(
    () => {
      if (!running && !applyingAll) onClose();
    },
    { disabled: !isOpen || running || applyingAll }
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !running && !applyingAll) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, running, applyingAll, onClose]);

  const readyCount = useMemo(
    () => entries.filter((e) => e.status === "ready").length,
    [entries]
  );

  if (!isOpen || typeof document === "undefined") return null;

  async function runAuditBatch() {
    if (running || places.length === 0) return;
    setRunning(true);
    setProgress(0);
    const list = places.slice(0, 25);

    for (let i = 0; i < list.length; i++) {
      const place = list[i];
      setEntries((prev) =>
        prev.map((e) => (e.place.id === place.id ? { ...e, status: "running", error: undefined } : e))
      );

      try {
        const currentDishes = (place.dishes || []).map((d) => d.name);
        const res = await enrichPlaceDraftWithAiAction({
          name: place.name,
          city: place.city || undefined,
          description: place.notes || undefined,
          existingTags: availableTags,
          availableOccasions: occasionsList.map((o) => ({ id: o.id, name: o.name })),
          currentTags: place.tags || [],
          currentOccasions: place.occasions || [],
          currentDishes,
          groupId: place.groupId ?? null,
          useWebSearch,
          locale: locale === "en" ? "en" : "es",
        });

        if (res.error || !res.enrichment) {
          setEntries((prev) =>
            prev.map((e) =>
              e.place.id === place.id
                ? { ...e, status: "error", error: res.error || t("ai.enrich_error") }
                : e
            )
          );
        } else {
          const info = res.enrichment;
          const currentSet = new Set((place.tags || []).map((x) => x.toLowerCase()));
          const addTags = info.tags.filter((tag) => !currentSet.has(tag.toLowerCase()));
          const removeTags = (info.removeTags ?? []).filter((tag) =>
            currentSet.has(tag.toLowerCase())
          );
          const hasOccDiff =
            info.occasionIds.length > 0 &&
            [...info.occasionIds].sort().join(",") !==
              [...(place.occasions || [])].sort().join(",");
          const hasPrice = Boolean(info.priceRange && info.priceRange !== (place.priceRange || "???"));
          const hasNote = Boolean(
            info.summaryNote && !(place.notes || "").includes(info.summaryNote)
          );
          const hasLocation = Boolean(
            (info.address && info.address !== (place.address || "").trim()) ||
              (info.city && info.city !== (place.city || "").trim()) ||
              (typeof info.latitude === "number" &&
                typeof info.longitude === "number" &&
                (place.latitude == null || place.longitude == null))
          );
          const hasClosed = Boolean(info.possibleClosed?.isClosed && !place.isClosed);

          if (
            addTags.length === 0 &&
            removeTags.length === 0 &&
            !hasOccDiff &&
            !hasPrice &&
            !hasNote &&
            !hasLocation &&
            !hasClosed
          ) {
            setEntries((prev) =>
              prev.map((e) =>
                e.place.id === place.id ? { ...e, status: "no_changes", enrichment: info } : e
              )
            );
          } else {
            const missingLoc = !place.address?.trim() || !place.city?.trim() || place.latitude == null || place.longitude == null;
            setEntries((prev) =>
              prev.map((e) =>
                e.place.id === place.id
                  ? {
                      ...e,
                      status: "ready",
                      enrichment: info,
                      addTags,
                      removeTags,
                      applyAddTags: addTags.length > 0,
                      applyRemoveTags: removeTags.length > 0,
                      applyOccasions: hasOccDiff && (place.occasions?.length ?? 0) === 0,
                      applyPrice: hasPrice && (!place.priceRange || place.priceRange === "???"),
                      applyNote: hasNote && !(place.notes || "").trim(),
                      applyLocation: hasLocation && missingLoc,
                      applyMarkClosed: hasClosed,
                    }
                  : e
              )
            );
          }
        }
      } catch {
        setEntries((prev) =>
          prev.map((e) =>
            e.place.id === place.id
              ? { ...e, status: "error", error: t("ai.enrich_error") }
              : e
          )
        );
      }

      setProgress(i + 1);
    }

    setRunning(false);
  }

  async function applyEntry(entry: AuditEntry): Promise<boolean> {
    if (!entry.enrichment || entry.status !== "ready") return false;
    const p = entry.place;
    const info = entry.enrichment;

    const removeSet = new Set(
      entry.applyRemoveTags ? entry.removeTags.map((x) => x.toLowerCase()) : []
    );
    const nextTags = (p.tags || []).filter((tag) => !removeSet.has(tag.toLowerCase()));
    const nextTagsLower = new Set(nextTags.map((x) => x.toLowerCase()));
    if (entry.applyAddTags) {
      for (const tag of entry.addTags) {
        if (!nextTagsLower.has(tag.toLowerCase())) {
          nextTags.push(tag);
          nextTagsLower.add(tag.toLowerCase());
        }
      }
    }

    const nextOccs =
      entry.applyOccasions && info.occasionIds.length > 0 ? info.occasionIds : p.occasions || [];
    const nextPrice =
      entry.applyPrice && info.priceRange ? info.priceRange : p.priceRange || "???";
    const nextNotes =
      entry.applyNote && info.summaryNote
        ? (p.notes || "").trim()
          ? `${p.notes!.trim()}\n${info.summaryNote}`
          : info.summaryNote
        : p.notes || "";
    const nextAddress =
      entry.applyLocation && info.address ? info.address : p.address || "";
    const nextCity = entry.applyLocation && info.city ? info.city : p.city || "";
    const nextLat =
      entry.applyLocation && typeof info.latitude === "number"
        ? info.latitude
        : p.latitude;
    const nextLng =
      entry.applyLocation && typeof info.longitude === "number"
        ? info.longitude
        : p.longitude;
    const nextClosed = entry.applyMarkClosed && info.possibleClosed?.isClosed ? true : Boolean(p.isClosed);

    const fd = new FormData();
    fd.set("name", p.name);
    fd.set("googleMapsUrl", p.googleMapsUrl || "");
    fd.set("address", nextAddress);
    fd.set("city", nextCity);
    fd.set("latitude", nextLat != null ? String(nextLat) : "");
    fd.set("longitude", nextLng != null ? String(nextLng) : "");
    fd.set("priceRange", nextPrice);
    fd.set("notes", nextNotes);
    fd.set("isClosed", nextClosed ? "true" : "false");
    nextOccs.forEach((o) => fd.append("occasions", o));
    nextTags.forEach((tg) => fd.append("tags", tg));

    const res = await updatePlaceAction(p.id, fd);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return false;
    }

    const updatedPlace: PlaceWithDetails = {
      ...p,
      address: nextAddress || null,
      city: nextCity || null,
      latitude: nextLat,
      longitude: nextLng,
      priceRange: nextPrice,
      notes: nextNotes || null,
      isClosed: nextClosed,
      occasions: nextOccs,
      tags: nextTags,
    };
    onPlaceUpdated(updatedPlace);
    setEntries((prev) =>
      prev.map((e) =>
        e.place.id === p.id ? { ...e, place: updatedPlace, status: "applied" } : e
      )
    );
    return true;
  }

  async function applyAllReady() {
    const ready = entries.filter((e) => e.status === "ready");
    if (ready.length === 0) return;
    setApplyingAll(true);
    let ok = 0;
    for (const entry of ready) {
      const done = await applyEntry(entry);
      if (done) ok++;
    }
    setApplyingAll(false);
    toast(t("bulk_ai_audit.applied_toast").replace("{count}", String(ok)), { kind: "success" });
  }

  const totalCount = Math.min(places.length, 25);

  return createPortal(
    <div
      className="fixed inset-0 z-[1150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm gm-backdrop-in"
      style={sheet.backdropStyle}
      onClick={() => {
        if (!running && !applyingAll) onClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        role="dialog"
        aria-modal="true"
        aria-label={t("bulk_ai_audit.title").replace("{count}", String(totalCount))}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base text-indigo-600 dark:text-indigo-400">
                auto_awesome
              </span>
              <span>{t("bulk_ai_audit.title").replace("{count}", String(totalCount))}</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {useWebSearch ? t("bulk_ai_audit.subtitle_web") : t("bulk_ai_audit.subtitle_local")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {entries.slice(0, 25).map((entry) => (
            <div
              key={entry.place.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                  {entry.place.name}
                  {entry.place.city ? (
                    <span className="ml-1.5 font-normal text-slate-500">· {entry.place.city}</span>
                  ) : null}
                </div>
                <span className="shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                  {entry.status === "pending" && t("bulk_ai_audit.status_pending")}
                  {entry.status === "running" && t("bulk_ai_audit.status_running")}
                  {entry.status === "ready" && t("bulk_ai_audit.status_ready")}
                  {entry.status === "applied" && t("bulk_ai_audit.status_applied")}
                  {entry.status === "no_changes" && t("bulk_ai_audit.status_ok")}
                  {entry.status === "error" && (entry.error || t("bulk_ai_audit.status_error"))}
                </span>
              </div>

              {entry.status === "ready" && entry.enrichment && (
                <div className="space-y-1.5 text-[11px] text-slate-700 dark:text-slate-200">
                  {entry.addTags.length > 0 && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entry.applyAddTags}
                        onChange={(e) =>
                          setEntries((prev) =>
                            prev.map((x) =>
                              x.place.id === entry.place.id
                                ? { ...x, applyAddTags: e.target.checked }
                                : x
                            )
                          )
                        }
                        className="rounded accent-emerald-600"
                      />
                      <span>
                        <strong className="text-emerald-700 dark:text-emerald-300">
                          {t("ai.audit_add_tags")}:
                        </strong>{" "}
                        {entry.addTags.map((tg) => `+${tg}`).join(", ")}
                      </span>
                    </label>
                  )}
                  {entry.removeTags.length > 0 && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entry.applyRemoveTags}
                        onChange={(e) =>
                          setEntries((prev) =>
                            prev.map((x) =>
                              x.place.id === entry.place.id
                                ? { ...x, applyRemoveTags: e.target.checked }
                                : x
                            )
                          )
                        }
                        className="rounded accent-rose-600"
                      />
                      <span>
                        <strong className="text-rose-700 dark:text-rose-300">
                          {t("ai.audit_remove_tags")}:
                        </strong>{" "}
                        {entry.removeTags.map((tg) => `-${tg}`).join(", ")}
                      </span>
                    </label>
                  )}
                  {entry.enrichment.priceRange &&
                    entry.enrichment.priceRange !== (entry.place.priceRange || "???") && (
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={entry.applyPrice}
                          onChange={(e) =>
                            setEntries((prev) =>
                              prev.map((x) =>
                                x.place.id === entry.place.id
                                  ? { ...x, applyPrice: e.target.checked }
                                  : x
                              )
                            )
                          }
                          className="rounded accent-indigo-600"
                        />
                        <span>
                          <strong>{t("ai.audit_price")}:</strong> {entry.place.priceRange || "???"} →{" "}
                          {entry.enrichment.priceRange}
                        </span>
                      </label>
                    )}
                  {entry.enrichment.summaryNote && (
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entry.applyNote}
                        onChange={(e) =>
                          setEntries((prev) =>
                            prev.map((x) =>
                              x.place.id === entry.place.id
                                ? { ...x, applyNote: e.target.checked }
                                : x
                            )
                          )
                        }
                        className="mt-0.5 rounded accent-indigo-600"
                      />
                      <span>
                        <strong>{t("ai.audit_note")}:</strong> {entry.enrichment.summaryNote}
                      </span>
                    </label>
                  )}
                  {(entry.enrichment.address || entry.enrichment.city) && (
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entry.applyLocation}
                        onChange={(e) =>
                          setEntries((prev) =>
                            prev.map((x) =>
                              x.place.id === entry.place.id
                                ? { ...x, applyLocation: e.target.checked }
                                : x
                            )
                          )
                        }
                        className="mt-0.5 rounded accent-indigo-600"
                      />
                      <span>
                        <strong>{t("ai.audit_location")}:</strong>{" "}
                        {[entry.enrichment.address, entry.enrichment.city].filter(Boolean).join(" · ")}
                      </span>
                    </label>
                  )}
                  {entry.enrichment.possibleClosed?.isClosed && !entry.place.isClosed && (
                    <label className="flex items-start gap-2 cursor-pointer text-rose-700 dark:text-rose-300">
                      <input
                        type="checkbox"
                        checked={entry.applyMarkClosed}
                        onChange={(e) =>
                          setEntries((prev) =>
                            prev.map((x) =>
                              x.place.id === entry.place.id
                                ? { ...x, applyMarkClosed: e.target.checked }
                                : x
                            )
                          )
                        }
                        className="mt-0.5 rounded accent-rose-600"
                      />
                      <span>
                        <strong>{t("ai.audit_possible_closed")}</strong>
                        {entry.enrichment.possibleClosed.reason
                          ? ` — ${entry.enrichment.possibleClosed.reason}`
                          : ""}
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {running ? `${progress} / ${totalCount}` : readyCount > 0 ? `${readyCount} ${t("bulk_ai_audit.status_ready")}` : ""}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {t("common.close")}
            </button>
            <button
              type="button"
              disabled={running || applyingAll}
              onClick={() => void runAuditBatch()}
              className="px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
            >
              {running ? t("bulk_ai_audit.running_btn") : t("bulk_ai_audit.start_btn")}
            </button>
            {readyCount > 0 && (
              <button
                type="button"
                disabled={running || applyingAll}
                onClick={() => void applyAllReady()}
                className="px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
              >
                {applyingAll
                  ? t("common.loading")
                  : t("bulk_ai_audit.apply_all_btn").replace("{count}", String(readyCount))}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
