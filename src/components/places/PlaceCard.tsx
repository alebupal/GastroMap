"use client";

import { useState, useEffect, useRef, memo } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import {
  deletePlaceAction,
  restorePlaceAction,
  getPlaceShareLinkAction,
  togglePlaceClosedAction,
  type PlaceWithDetails,
} from "@/lib/actions/places";
import {
  setFavoriteAction,
  setPersonalStatusAction,
} from "@/lib/actions/interactions";
import { enqueueOfflineMutation } from "@/lib/offlineQueue";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { LinkifiedText } from "@/components/ui/LinkifiedText";
import { OccasionIcon } from "@/components/ui/OccasionIcon";
import { getGoogleSearchHref, getMapsHref } from "@/lib/maps";
import { copyText } from "@/lib/clipboard";
import { getTravelTimeEstimates } from "@/lib/route-order";

interface FixedPopoverPosition {
  top?: number;
  bottom?: number;
  left: number;
}

function computeFixedPopoverPosition(
  rect: DOMRect,
  menuWidth: number,
  estimatedHeight: number,
  preferAbove: boolean
): FixedPopoverPosition {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" ? window.innerHeight : 768;
  const left = Math.max(8, Math.min(rect.right - menuWidth, vw - menuWidth - 8));
  const spaceAbove = rect.top - 8;
  const spaceBelow = vh - rect.bottom - 8;
  const openAbove = preferAbove
    ? spaceAbove >= estimatedHeight || spaceAbove > spaceBelow
    : spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

  if (openAbove) {
    return {
      bottom: Math.max(8, vh - rect.top + 6),
      left,
    };
  }
  return {
    top: Math.max(8, rect.bottom + 6),
    left,
  };
}

const PlaceCommentsThread = dynamic(() =>
  import("./PlaceCommentsThread").then((m) => m.PlaceCommentsThread)
);
const PlacePersonalNotesModal = dynamic(() =>
  import("./PlacePersonalNotesModal").then((m) => m.PlacePersonalNotesModal)
);
const EditPlaceModal = dynamic(() =>
  import("./EditPlaceModal").then((m) => m.EditPlaceModal)
);
const AddToListModal = dynamic(() =>
  import("./AddToListModal").then((m) => m.AddToListModal)
);
const CopyPlaceModal = dynamic(() =>
  import("./CopyPlaceModal").then((m) => m.CopyPlaceModal)
);
const AddToCalendarModal = dynamic(() =>
  import("./AddToCalendarModal").then((m) => m.AddToCalendarModal)
);
import type { CopyTargetSpaceOption } from "./CopyPlaceModal";

const PRICE_RANGE_LABELS: Record<string, string> = {
  "€": "< 20 €",
  "€€": "20-30 €",
  "€€€": "30-40 €",
  "€€€€": "> 40 €",
  "???": "???",
};

interface PlaceCardProps {
  place: PlaceWithDetails;
  currentUserId: string;
  isAdmin: boolean;
  occasionMap?: Record<string, { name: string; icon: string }>;
  occasionsList?: Array<{ id: string; name: string; icon: string }>;
  availableTags?: string[];
  onSelectOnMap?: () => void;
  onSelectPlaceId?: (placeId: string) => void;
  isCompared?: boolean;
  onToggleCompare?: () => void;
  onToggleCompareId?: (placeId: string) => void;
  onPersonalUpdate?: (
    placeId: string,
    patch: Partial<
      Pick<PlaceWithDetails, "isFavorite" | "personalStatus" | "rating" | "privateNotes" | "isClosed">
    >
  ) => void;
  availableSpaces?: CopyTargetSpaceOption[];
  showSpaceBadge?: boolean;
  isSpaceAdmin?: boolean;
  isSelected?: boolean;
  compact?: boolean;
  onFindNearby?: (place: { name: string; latitude: number; longitude: number }) => void;
}

function PlaceCardComponent({
  place,
  currentUserId,
  isAdmin,
  occasionMap = {},
  occasionsList = [],
  availableTags = [],
  onSelectOnMap,
  onSelectPlaceId,
  isCompared = false,
  onToggleCompare,
  onToggleCompareId,
  onPersonalUpdate,
  availableSpaces = [],
  showSpaceBadge = false,
  isSpaceAdmin = false,
  isSelected = false,
  compact = false,
  onFindNearby,
}: PlaceCardProps) {
  const { t } = useT();
  const { toast } = useToast();
  const [deleting, setDeleting] = useState(false);
  const [favorite, setFavorite] = useState(place.isFavorite ?? false);
  const [personalStatus, setPersonalStatus] = useState<"pending" | "visited" | null>(
    place.personalStatus ?? null
  );
  const [rating, setRating] = useState<number | null>(place.rating ?? null);
  const [privateNotes, setPrivateNotes] = useState<string | null>(place.privateNotes ?? null);
  const [closed, setClosed] = useState(place.isClosed ?? false);
  const [commentsCount, setCommentsCount] = useState(place.commentsCount ?? 0);
  const [showComments, setShowComments] = useState(false);
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddToListModal, setShowAddToListModal] = useState(false);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [copiedPlace, setCopiedPlace] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const actionsBtnRef = useRef<HTMLButtonElement | null>(null);
  const shareBtnRef = useRef<HTMLButtonElement | null>(null);
  const [actionsMenuPos, setActionsMenuPos] = useState<FixedPopoverPosition | null>(null);
  const [shareMenuPos, setShareMenuPos] = useState<FixedPopoverPosition | null>(null);

  useEffect(() => {
    if (!showActionsMenu && !showShareMenu) return;
    const closeAll = () => {
      setShowActionsMenu(false);
      setShowShareMenu(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAll();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", closeAll, { capture: true, passive: true });
    window.addEventListener("resize", closeAll);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", closeAll, { capture: true });
      window.removeEventListener("resize", closeAll);
    };
  }, [showActionsMenu, showShareMenu]);
  const [showAllTags, setShowAllTags] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);

  // Sincronizar estado local si cambian los datos externos (ej. importación o edición)
  useEffect(() => {
    setFavorite(place.isFavorite ?? false);
    setPersonalStatus(place.personalStatus ?? null);
    setRating(place.rating ?? null);
    setPrivateNotes(place.privateNotes ?? null);
    setClosed(place.isClosed ?? false);
    setCommentsCount(place.commentsCount ?? 0);
  }, [
    place.isFavorite,
    place.personalStatus,
    place.rating,
    place.privateNotes,
    place.isClosed,
    place.commentsCount,
  ]);

  function buildShareText() {
    const parts = [place.name];
    if (place.address || place.city) {
      parts.push([place.address, place.city].filter(Boolean).join(", "));
    }
    const mapsLink = getMapsHref(place) || "";
    if (mapsLink) parts.push(mapsLink);
    return { text: parts.join(" — "), mapsLink };
  }

  async function handleCopyPlace() {
    const { text } = buildShareText();
    const ok = await copyText(text);
    if (ok) {
      setCopiedPlace(true);
      setShowShareMenu(false);
      toast(t("cards.copied_place_toast"), { kind: "success" });
      setTimeout(() => setCopiedPlace(false), 1800);
    }
  }

  async function handleNativeShare() {
    const { text, mapsLink } = buildShareText();
    setShowShareMenu(false);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: place.name,
          text,
          url: mapsLink || undefined,
        });
      } catch {
        // Usuario canceló el diálogo nativo
      }
    }
  }

  function handleWhatsAppShare() {
    const { text } = buildShareText();
    setShowShareMenu(false);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  async function handleInstagramShare() {
    const { text } = buildShareText();
    setShowShareMenu(false);
    const ok = await copyText(text);
    if (ok) {
      toast(t("cards.instagram_copied_toast"), { kind: "info" });
    }
    window.open("https://www.instagram.com/direct/inbox/", "_blank", "noopener,noreferrer");
  }

  async function handleCopyPublicLink() {
    setShowShareMenu(false);
    const res = await getPlaceShareLinkAction(place.id);
    if (res.error || !res.path) {
      toast(res.error || "Error", { kind: "error" });
      return;
    }
    const url = `${window.location.origin}${res.path}`;
    const ok = await copyText(url);
    if (ok) {
      setCopiedPlace(true);
      setTimeout(() => setCopiedPlace(false), 1800);
      toast(t("cards.share_public_copied"), { kind: "success" });
    }
  }

  const canDelete = place.canDelete ?? (isAdmin || isSpaceAdmin || place.createdById === currentUserId);
  const canEdit = place.canEdit ?? (isAdmin || isSpaceAdmin || place.createdById === currentUserId);
  const canCopyToOtherSpace = availableSpaces.some((s) =>
    s.isPersonal ? place.groupId !== null : s.id !== place.groupId
  );

  async function handleDelete() {
    if (!confirm(t("places.delete_confirm", { name: place.name }))) return;
    setDeleting(true);
    const res = await deletePlaceAction(place.id);
    if (res?.error) {
      setDeleting(false);
      toast(res.error, { kind: "error" });
    } else {
      toast(t("places.delete_success", { name: place.name }), {
        kind: "success",
        actionLabel: t("places.undo"),
        onAction: async () => {
          const restored = await restorePlaceAction(place.id);
          if (restored?.success) {
            window.location.reload();
          }
        },
      });
    }
  }

  async function handleToggleClosed() {
    const nextClosed = !closed;
    setClosed(nextClosed);
    onPersonalUpdate?.(place.id, { isClosed: nextClosed });
    const res = await togglePlaceClosedAction(place.id, nextClosed);
    if (res?.error) {
      setClosed(!nextClosed);
      onPersonalUpdate?.(place.id, { isClosed: !nextClosed });
      toast(res.error, { kind: "error" });
    } else {
      toast(
        nextClosed ? t("cards.marked_closed_toast") : t("cards.marked_open_toast"),
        { kind: "success" }
      );
    }
  }

  async function handleToggleFavorite() {
    const nextFav = !favorite;
    setFavorite(nextFav);
    onPersonalUpdate?.(place.id, { isFavorite: nextFav });
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await enqueueOfflineMutation({
        type: "set_favorite",
        placeId: place.id,
        favorite: nextFav,
      });
      toast(t("offline.queued_toast"), { kind: "info" });
      return;
    }
    try {
      await setFavoriteAction(place.id, nextFav);
    } catch {
      await enqueueOfflineMutation({
        type: "set_favorite",
        placeId: place.id,
        favorite: nextFav,
      });
      toast(t("offline.queued_toast"), { kind: "info" });
    }
  }

  async function handleStatusChange(newStatus: "pending" | "visited" | null) {
    const finalStatus = personalStatus === newStatus ? null : newStatus;
    setPersonalStatus(finalStatus);
    onPersonalUpdate?.(place.id, { personalStatus: finalStatus });
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      await enqueueOfflineMutation({
        type: "set_status",
        placeId: place.id,
        status: finalStatus,
      });
      toast(t("offline.queued_toast"), { kind: "info" });
      return;
    }
    try {
      await setPersonalStatusAction(place.id, finalStatus);
      if (finalStatus === "visited" && rating === null) {
        toast(t("cards.visited_rate_prompt"), {
          kind: "info",
          actionLabel: t("cards.rate_now_btn"),
          onAction: () => setShowNotesModal(true),
        });
      }
    } catch {
      await enqueueOfflineMutation({
        type: "set_status",
        placeId: place.id,
        status: finalStatus,
      });
      toast(t("offline.queued_toast"), { kind: "info" });
    }
  }

  const hasCoords = place.latitude != null && place.longitude != null;
  const isRecentNew =
    Boolean(place.createdAt) &&
    Date.now() - new Date(place.createdAt).getTime() < 7 * 24 * 60 * 60 * 1000;

  return (
    <article
      id={`place-card-${place.id}`}
      className={`w-full ${compact ? "p-3 gap-2" : "p-4 gap-3"} rounded-2xl border gm-card-hover text-left flex flex-col justify-between shadow-sm hover:shadow-md relative ${
        closed
          ? "bg-slate-50/90 dark:bg-slate-900/60 opacity-85"
          : "bg-white dark:bg-slate-900"
      } ${
        isSelected
          ? "ring-2 ring-orange-500/50 border-orange-500 shadow-md gm-focus-pulse"
          : closed
            ? "border-rose-200/80 dark:border-rose-900/50"
            : "border-slate-200/80 dark:border-slate-800"
      }`}
    >
      <div>
        {/* Cabecera de Tarjeta: Avatar iniciales + Nombre a la izquierda | Precio + Favorito + Menú a la derecha */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-orange-100 dark:bg-orange-950/80 text-orange-900 dark:text-orange-200 font-bold text-sm flex items-center justify-center shrink-0 shadow-xs border border-orange-200/60 dark:border-orange-800/60">
              {place.name
                .split(/\s+/)
                .filter(Boolean)
                .map((w) => w.charAt(0))
                .slice(0, 2)
                .join("")
                .toUpperCase() || "🍴"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className={`font-bold text-[15px] sm:text-base leading-snug break-words ${
                  closed
                    ? "line-through text-slate-500 dark:text-slate-400"
                    : "text-slate-900 dark:text-slate-100"
                }`}>
                  {place.name}
                </h3>
                {closed && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                    ⚠️ {t("cards.closed_perm_badge")}
                  </span>
                )}
                {isRecentNew && !closed && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 text-[9.5px] font-extrabold uppercase tracking-wider shrink-0">
                    {t("cards.new_badge")}
                  </span>
                )}
                {typeof place.distanceMeters === "number" && (() => {
                  const eta = getTravelTimeEstimates(place.distanceMeters);
                  return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 text-[10px] font-semibold shrink-0">
                      <span className="material-symbols-outlined text-[12px] leading-none">near_me</span>
                      <span>
                        {place.distanceMeters < 1000
                          ? `${place.distanceMeters} m`
                          : `${(place.distanceMeters / 1000).toFixed(1)} km`}
                      </span>
                      <span className="opacity-85">
                        · {t("cards.eta_walk", { time: eta.walkText })} · {t("cards.eta_drive", { time: eta.driveText })}
                      </span>
                    </span>
                  );
                })()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="px-2 py-0.5 rounded-full bg-[#6ffbbe] text-[#005236] font-bold text-[11px] shadow-xs">
              {PRICE_RANGE_LABELS[place.priceRange] || place.priceRange}
            </span>
            <button
              type="button"
              onClick={handleToggleFavorite}
              className="text-slate-400 hover:text-red-500 p-0.5 transition cursor-pointer hover:scale-110"
              title={favorite ? t("places.remove_favorite") : t("places.add_favorite")}
              aria-label={favorite ? t("places.remove_favorite") : t("places.add_favorite")}
            >
              <span
                key={favorite ? "fav-on" : "fav-off"}
                className={`material-symbols-outlined text-lg leading-none ${favorite ? "text-red-500 gm-pop" : ""}`}
                style={favorite ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                favorite
              </span>
            </button>

            <div className="relative">
              <button
                ref={actionsBtnRef}
                type="button"
                onClick={() => {
                  if (showActionsMenu) {
                    setShowActionsMenu(false);
                    return;
                  }
                  setShowShareMenu(false);
                  const rect = actionsBtnRef.current?.getBoundingClientRect();
                  if (rect) {
                    setActionsMenuPos(computeFixedPopoverPosition(rect, 208, 280, false));
                  }
                  setShowActionsMenu(true);
                }}
                aria-label={t("common.actions")}
                aria-expanded={showActionsMenu}
                title={t("common.actions")}
                className={`p-1 rounded-full transition cursor-pointer active:scale-95 ${
                  showActionsMenu
                    ? "bg-[#f2f3ff] dark:bg-slate-800 text-orange-600 dark:text-orange-400"
                    : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span className="material-symbols-outlined text-lg leading-none">more_vert</span>
              </button>

              {showActionsMenu && actionsMenuPos && typeof document !== "undefined" &&
                createPortal(
                <>
                  <div
                    className="fixed inset-0 z-[1240]"
                    onClick={() => setShowActionsMenu(false)}
                  />
                  <div
                    style={{
                      top: actionsMenuPos.top,
                      bottom: actionsMenuPos.bottom,
                      left: actionsMenuPos.left,
                    }}
                    className="fixed w-52 max-h-[75dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 shadow-2xl z-[1250] p-1.5 space-y-0.5 gm-popover-in text-left"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowActionsMenu(false);
                        setShowAddToListModal(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none text-orange-600">bookmark_add</span>
                      <span>{t("lists.save_to_list_action")}</span>
                    </button>
                    {canCopyToOtherSpace && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowActionsMenu(false);
                          setShowCopyModal(true);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                      >
                        <span className="material-symbols-outlined text-base leading-none text-orange-600">library_add</span>
                        <span>{t("spaces.copy_to_space_menu")}</span>
                      </button>
                    )}
                    <a
                      href={getGoogleSearchHref(place.name, place.city)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShowActionsMenu(false)}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none text-orange-600">travel_explore</span>
                      <span>{t("cards.search_google")}</span>
                    </a>
                    {hasCoords && onFindNearby && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowActionsMenu(false);
                          onFindNearby({
                            name: place.name,
                            latitude: Number(place.latitude),
                            longitude: Number(place.longitude),
                          });
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition cursor-pointer text-left"
                      >
                        <span className="material-symbols-outlined text-base leading-none">radar</span>
                        <span>{t("cards.find_nearby")}</span>
                      </button>
                    )}
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setShowActionsMenu(false);
                            setShowEditModal(true);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                        >
                          <span className="material-symbols-outlined text-base leading-none text-orange-600">edit</span>
                          <span>{t("common.edit")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowActionsMenu(false);
                            handleToggleClosed();
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer text-left ${
                            closed
                              ? "text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                              : "text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                          }`}
                        >
                          <span className="material-symbols-outlined text-base leading-none">
                            {closed ? "storefront" : "store_mall_directory"}
                          </span>
                          <span>
                            {closed ? t("cards.reopen_place") : t("cards.mark_closed_perm")}
                          </span>
                        </button>
                      </>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowActionsMenu(false);
                          handleDelete();
                        }}
                        disabled={deleting}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer disabled:opacity-40 text-left"
                      >
                        <span className="material-symbols-outlined text-base leading-none">delete</span>
                        <span>{t("common.delete")}</span>
                      </button>
                    )}
                  </div>
                </>,
                document.body
              )}
            </div>
          </div>
        </div>

        {/* Ubicación a ancho completo para que nunca se corte en móvil */}
        {(place.city || place.address) && (
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex items-center gap-1 min-w-0">
            <span className="material-symbols-outlined text-sm text-orange-600 leading-none shrink-0">location_on</span>
            <span className="truncate">
              {place.city ? `${place.city}` : ""}
              {place.city && place.address ? " • " : ""}
              {place.address || ""}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const textToCopy = place.address || place.city || "";
                if (!textToCopy) return;
                copyText(textToCopy).then((ok) => {
                  if (ok) {
                    setCopiedAddress(true);
                    toast(t("cards.address_copied"), { kind: "success" });
                    setTimeout(() => setCopiedAddress(false), 2000);
                  }
                });
              }}
              className="p-0.5 rounded text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
              title={t("cards.copy_address")}
              aria-label={t("cards.copy_address")}
            >
              <span className="material-symbols-outlined text-[13px] leading-none block">
                {copiedAddress ? "check" : "content_copy"}
              </span>
            </button>
          </div>
        )}

        {/* Fila única compacta: Contexto (Grupo / Por descubrir) | Categorías + Etiquetas */}
        {(showSpaceBadge || !personalStatus || place.occasions.length > 0 || place.tags.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            {showSpaceBadge && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300/80 dark:border-slate-700 font-extrabold text-[10px] shadow-2xs">
                <span>{place.groupId ? place.groupIcon || "🍻" : "🏠"}</span>
                <span>{place.groupId ? place.groupName || "Grupo" : t("spaces.personal_map")}</span>
              </span>
            )}
            {!personalStatus && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-dashed border-indigo-300 dark:border-indigo-700/80 font-bold text-[11px]">
                <span className="material-symbols-outlined text-[12px] leading-none">auto_awesome</span>
                <span>{t("places.unexplored")}</span>
              </span>
            )}
            {(showSpaceBadge || !personalStatus) &&
              (place.occasions.length > 0 || place.tags.length > 0) && (
                <span
                  aria-hidden="true"
                  className="h-3.5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0"
                />
              )}
            {place.occasions.map((occId) => {
              const info = occasionMap[occId] || { name: occId, icon: "🏷️" };
              return (
                <span
                  key={occId}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-[11px]"
                >
                  <OccasionIcon icon={info.icon} msClassName="text-[13px]" />
                  <span>{info.name}</span>
                </span>
              );
            })}
            {!compact && (showAllTags ? place.tags : place.tags.slice(0, 5)).map((tg) => (
              <span
                key={tg}
                className="px-1.5 py-0.5 rounded-md bg-slate-100/80 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[11px] font-medium"
              >
                #{tg}
              </span>
            ))}
            {!compact && place.tags.length > 5 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowAllTags((prev) => !prev);
                }}
                className="px-2 py-0.5 rounded-md bg-orange-50/80 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-950/70 text-[11px] font-bold transition cursor-pointer"
              >
                {showAllTags
                  ? t("assistant.show_less")
                  : t("assistant.more_tags", { count: place.tags.length - 5 })}
              </button>
            )}
          </div>
        )}

        {/* Notas públicas del creador */}
        {!compact && place.notes && (
          <p className="mt-2 text-xs text-slate-700 dark:text-slate-300 italic bg-amber-50/60 dark:bg-slate-800/40 p-2.5 rounded-xl border-l-2 border-orange-500/80">
            «<LinkifiedText text={place.notes} />»
          </p>
        )}

        {/* Notas privadas personales (solo visibles por el usuario logueado) */}
        {!compact && privateNotes && (
          <div className="mt-2 text-xs text-amber-900 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/40 flex items-start justify-between gap-2">
            <span className="italic inline-flex items-start gap-1">
              <span className="material-symbols-outlined text-[14px] leading-none mt-0.5 text-amber-600 dark:text-amber-400 shrink-0">
                lock
              </span>
              <span>
                <LinkifiedText text={privateNotes} />
              </span>
            </span>
            <button
              type="button"
              onClick={() => setShowComments(true)}
              className="text-[10px] text-amber-700 dark:text-amber-400 font-bold hover:underline shrink-0 cursor-pointer"
            >
              {t("common.edit")}
            </button>
          </div>
        )}

        {/* Barra de Colección Personal (Quiero ir, Ya he ido, Mi nota) */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 pt-2.5 border-t border-slate-100 dark:border-slate-800/60">
          <button
            type="button"
            onClick={() => handleStatusChange("pending")}
            aria-label={personalStatus === "pending" ? t("places.remove_pending") : t("places.add_pending")}
            className={`py-2 sm:py-1.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold transition cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 active:scale-95 min-w-0 ${
              personalStatus === "pending"
                ? "bg-[#fea619] text-[#2a1700] shadow-xs"
                : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold"
            }`}
          >
            <span
              key={personalStatus === "pending" ? "pend-on" : "pend-off"}
              className={`material-symbols-outlined text-[16px] leading-none shrink-0 ${
                personalStatus === "pending" ? "gm-pop" : ""
              }`}
            >
              schedule
            </span>
            <span className="leading-tight whitespace-nowrap">{t("cards.pending")}</span>
          </button>

          <button
            type="button"
            onClick={() => handleStatusChange("visited")}
            aria-label={personalStatus === "visited" ? t("places.remove_visited") : t("places.mark_visited")}
            className={`py-2 sm:py-1.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold transition cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 active:scale-95 min-w-0 ${
              personalStatus === "visited"
                ? "bg-orange-600 text-white shadow-xs"
                : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold"
            }`}
          >
            <span
              key={personalStatus === "visited" ? "vis-on" : "vis-off"}
              className={`material-symbols-outlined text-[16px] leading-none shrink-0 ${
                personalStatus === "visited"
                  ? "text-white gm-pop"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              check_circle
            </span>
            <span className="leading-tight whitespace-nowrap">{t("cards.visited")}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNotesModal(true)}
            aria-label={t("cards.add_note_tooltip")}
            className={`py-2 sm:py-1.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold transition cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 active:scale-95 min-w-0 ${
              rating !== null
                ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 font-bold"
                : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
            title={t("help.tip_my_note")}
          >
            <span
              className="material-symbols-outlined text-[16px] leading-none text-amber-500 shrink-0"
              style={rating !== null ? { fontVariationSettings: "'FILL' 1" } : undefined}
            >
              star
            </span>
            <span className="leading-tight whitespace-nowrap">
              {rating !== null ? `${rating} / 10` : t("cards.private_note")}
            </span>
          </button>
        </div>
      </div>

      {/* Pie de tarjeta: en móvil barra uniforme de acciones + autor abajo; en desktop 1 fila horizontal */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between text-[11px] text-slate-500 dark:text-slate-400 gap-2">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0 pt-1 sm:pt-0 border-t border-slate-100/80 dark:border-slate-800/50 sm:border-t-0">
          {place.createdByUsername === "usuario_eliminado" ? (
            <>
              <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] flex items-center justify-center border border-slate-200 dark:border-slate-700 shrink-0">
                👻
              </span>
              <span className="font-semibold italic text-slate-400 dark:text-slate-500">
                @usuario_eliminado
              </span>
            </>
          ) : (
            <>
              <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-900 dark:text-orange-200 font-bold text-[9px] flex items-center justify-center border border-orange-200/70 dark:border-orange-800/60 shrink-0">
                {(place.createdByUsername || place.createdByName || "A").charAt(0).toUpperCase()}
              </span>
              <span className="font-bold text-slate-700 dark:text-slate-300">
                @{place.createdByUsername || place.createdByName.toLowerCase().replace(/\s+/g, "")}
              </span>
            </>
          )}
          {(() => {
            if (!place.groupId) return null;
            const pendingCount = place.pendingUserIds?.length || 0;
            const visitedCount = place.visitedUserIds?.length || 0;
            const hasGroupAvg = (place.groupRatingsCount || 0) >= 2 && place.groupRatingAvg != null;
            if (pendingCount === 0 && visitedCount === 0 && !hasGroupAvg) return null;

            const parts: string[] = [];
            if (pendingCount > 0) {
              parts.push(
                pendingCount === 1
                  ? t("cards.group_pulse_pending_one")
                  : t("cards.group_pulse_pending", { count: pendingCount })
              );
            }
            if (visitedCount > 0) {
              parts.push(
                visitedCount === 1
                  ? t("cards.group_pulse_visited_one")
                  : t("cards.group_pulse_visited", { count: visitedCount })
              );
            }
            if (hasGroupAvg && place.groupRatingAvg != null) {
              parts.push(`★ ${place.groupRatingAvg.toFixed(1)}`);
            }

            const tooltipText =
              hasGroupAvg && place.groupRatingAvg != null
                ? t("cards.group_pulse_rating", {
                    avg: place.groupRatingAvg.toFixed(1),
                    count: place.groupRatingsCount || 0,
                  })
                : undefined;

            return (
              <span
                className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-400 dark:text-slate-500"
                title={tooltipText}
              >
                <span aria-hidden="true">·</span>
                <span className="material-symbols-outlined text-[13px] leading-none">group</span>
                <span>{parts.join(" · ")}</span>
              </span>
            );
          })()}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-1 sm:gap-2 sm:flex-wrap w-full sm:w-auto">
          {/* Botón de comentarios */}
          <button
            type="button"
            onClick={() => setShowComments(!showComments)}
            aria-label={`${t("cards.comments")} (${commentsCount})`}
            className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 hover:text-orange-600 hover:bg-[#f2f3ff] dark:hover:bg-slate-800/80 sm:hover:bg-transparent transition cursor-pointer py-1.5 sm:py-0.5 px-0.5 sm:px-1 rounded-xl whitespace-nowrap"
            title={t("help.tip_comments")}
          >
            <span className="relative inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[16px] sm:text-sm leading-none">chat_bubble_outline</span>
              {commentsCount > 0 && (
                <span className="sm:hidden absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-orange-600 text-white text-[9px] font-extrabold flex items-center justify-center leading-none shadow-xs">
                  {commentsCount}
                </span>
              )}
            </span>
            <span className="text-[9.5px] sm:text-[11px] leading-tight">
              <span className="sm:hidden">{t("cards.comments")}</span>
              <span className="hidden sm:inline">
                {commentsCount > 0 ? `${t("cards.comments")} (${commentsCount})` : t("cards.comments")}
              </span>
            </span>
          </button>

          {(onToggleCompareId || onToggleCompare) && (
            <button
              type="button"
              onClick={() => (onToggleCompareId ? onToggleCompareId(place.id) : onToggleCompare?.())}
              aria-pressed={isCompared}
              aria-label={isCompared ? t("places.remove_compare") : t("places.add_compare")}
              title={isCompared ? t("places.remove_compare") : t("places.compare_side_by_side")}
              className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition cursor-pointer whitespace-nowrap rounded-xl py-1.5 sm:py-0.5 px-0.5 sm:px-1 ${
                isCompared
                  ? "sm:px-2 sm:rounded-full bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800/60 font-bold"
                  : "hover:text-orange-600 hover:bg-[#f2f3ff] dark:hover:bg-slate-800/80 sm:hover:bg-transparent"
              }`}
            >
              <span className="material-symbols-outlined text-[16px] sm:text-sm leading-none">compare_arrows</span>
              <span className="text-[9.5px] sm:text-[11px] leading-tight">{t("cards.compare")}</span>
            </button>
          )}

          {hasCoords && (onSelectPlaceId || onSelectOnMap) && (
            <button
              onClick={() => (onSelectPlaceId ? onSelectPlaceId(place.id) : onSelectOnMap?.())}
              type="button"
              aria-label={t("places.view_map")}
              className="group flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950/40 sm:hover:bg-transparent font-bold cursor-pointer py-1.5 sm:py-0.5 px-0.5 sm:px-1 rounded-xl whitespace-nowrap transition"
              title="Centrar en mapa"
            >
              <span className="material-symbols-outlined text-[16px] sm:text-sm leading-none no-underline">explore</span>
              <span className="text-[9.5px] sm:text-[11px] leading-tight group-hover:underline underline-offset-2">{t("places.view_map")}</span>
            </button>
          )}

          {(() => {
            const effectiveMapsHref = getMapsHref(place);
            if (!effectiveMapsHref) return null;
            return (
              <a
                href={effectiveMapsHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Maps: ${place.name}`}
                className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 hover:text-orange-600 hover:bg-[#f2f3ff] dark:hover:bg-slate-800/80 sm:hover:bg-transparent font-medium transition py-1.5 sm:py-0.5 px-0.5 sm:px-1 rounded-xl whitespace-nowrap"
                title="Abrir en Google Maps"
              >
                <span className="material-symbols-outlined text-[16px] sm:text-sm leading-none">open_in_new</span>
                <span className="text-[9.5px] sm:text-[11px] leading-tight">
                  <span className="sm:hidden">Maps</span>
                  <span className="hidden sm:inline">Google Maps</span>
                </span>
              </a>
            );
          })()}

          <div className="relative">
            <button
              ref={shareBtnRef}
              type="button"
              onClick={() => {
                if (showShareMenu) {
                  setShowShareMenu(false);
                  return;
                }
                setShowActionsMenu(false);
                const rect = shareBtnRef.current?.getBoundingClientRect();
                if (rect) {
                  setShareMenuPos(computeFixedPopoverPosition(rect, 196, 330, true));
                }
                setShowShareMenu(true);
              }}
              aria-label={t("cards.copy_place_tooltip")}
              aria-expanded={showShareMenu}
              title={t("cards.copy_place_tooltip")}
              className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition cursor-pointer py-1.5 sm:py-0.5 px-1 rounded-xl active:scale-95 ${
                copiedPlace
                  ? "text-emerald-600 dark:text-emerald-400 font-bold"
                  : showShareMenu
                  ? "text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 sm:bg-transparent font-bold"
                  : "hover:text-orange-600 hover:bg-[#f2f3ff] dark:hover:bg-slate-800/80 sm:hover:bg-transparent"
              }`}
            >
              <span
                key={copiedPlace ? "copy-ok" : "copy-idle"}
                className={`material-symbols-outlined text-[16px] sm:text-sm leading-none ${copiedPlace ? "gm-pop" : ""}`}
              >
                {copiedPlace ? "check" : "share"}
              </span>
              <span className="text-[9.5px] sm:text-[11px] leading-tight">{t("cards.copy_place")}</span>
            </button>

            {showShareMenu && shareMenuPos && typeof document !== "undefined" &&
              createPortal(
              <>
                <div
                  className="fixed inset-0 z-[1240]"
                  onClick={() => setShowShareMenu(false)}
                />
                <div
                  style={{
                    top: shareMenuPos.top,
                    bottom: shareMenuPos.bottom,
                    left: shareMenuPos.left,
                  }}
                  className="fixed w-48 max-h-[75dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 shadow-2xl z-[1250] p-1.5 space-y-0.5 gm-popover-in text-left"
                >
                  <button
                    type="button"
                    onClick={handleWhatsAppShare}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-base leading-none">chat</span>
                    <span>{t("cards.share_whatsapp")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleInstagramShare}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-pink-600 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/50 transition cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-base leading-none">photo_camera</span>
                    <span>{t("cards.share_instagram")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyPublicLink}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-base leading-none">link</span>
                    <span>{t("cards.share_public_link")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyPlace}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-base leading-none text-slate-500">content_copy</span>
                    <span>{t("cards.copy_place_tooltip")}</span>
                  </button>
                  {hasCoords && (
                    <>
                      <a
                        href={`https://maps.apple.com/?ll=${place.latitude},${place.longitude}&q=${encodeURIComponent(place.name)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setShowShareMenu(false)}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition text-left"
                      >
                        <span className="material-symbols-outlined text-base leading-none text-blue-600">explore</span>
                        <span>{t("cards.apple_maps")}</span>
                      </a>
                      <a
                        href={`https://waze.com/ul?ll=${place.latitude},${place.longitude}&navigate=yes`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setShowShareMenu(false)}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition text-left"
                      >
                        <span className="material-symbols-outlined text-base leading-none text-sky-500">directions_car</span>
                        <span>{t("cards.open_waze")}</span>
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          setShowShareMenu(false);
                          const ok = await copyText(`${place.latitude}, ${place.longitude}`);
                          if (ok) toast(t("cards.coords_copied_toast"), { kind: "success" });
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                      >
                        <span className="material-symbols-outlined text-base leading-none text-slate-500">pin_drop</span>
                        <span>{t("cards.copy_coords")}</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowShareMenu(false);
                      setShowCalendarModal(true);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-base leading-none text-indigo-600">calendar_add_on</span>
                    <span>{t("calendar.add_btn")}</span>
                  </button>
                  {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none text-orange-600">ios_share</span>
                      <span>{t("cards.share_native")}</span>
                    </button>
                  )}
                </div>
              </>,
              document.body
            )}
          </div>
        </div>
      </div>

      {/* Modales montados bajo demanda solo cuando están abiertos (evita 80 instancias inactivas en lista) */}
      {showComments && (
        <PlaceCommentsThread
          placeId={place.id}
          placeName={place.name}
          placeCity={place.city}
          placeAddress={place.address}
          privateNotes={privateNotes}
          personalRating={rating}
          currentUserId={currentUserId}
          isAdmin={isAdmin || isSpaceAdmin}
          groupId={place.groupId ?? null}
          isOpen={showComments}
          onClose={() => setShowComments(false)}
          onCommentsCountChange={(count) => setCommentsCount(count)}
          onPrivateNotesSaved={(newNotes) => {
            setPrivateNotes(newNotes);
            onPersonalUpdate?.(place.id, { privateNotes: newNotes });
          }}
          onOpenPrivateNotesModal={() => setShowNotesModal(true)}
        />
      )}

      {showNotesModal && (
        <PlacePersonalNotesModal
          placeId={place.id}
          placeName={place.name}
          initialRating={rating}
          initialNotes={privateNotes}
          isOpen={showNotesModal}
          onClose={() => setShowNotesModal(false)}
          onSave={(newRating, newNotes) => {
            setRating(newRating);
            if (newNotes !== undefined) {
              setPrivateNotes(newNotes);
              onPersonalUpdate?.(place.id, { rating: newRating, privateNotes: newNotes });
            } else {
              onPersonalUpdate?.(place.id, { rating: newRating });
            }
          }}
        />
      )}

      {showAddToListModal && (
        <AddToListModal
          placeId={place.id}
          placeName={place.name}
          isOpen={showAddToListModal}
          onClose={() => setShowAddToListModal(false)}
        />
      )}

      {showCopyModal && (
        <CopyPlaceModal
          placeId={place.id}
          placeName={place.name}
          currentGroupId={place.groupId ?? null}
          availableSpaces={availableSpaces}
          isOpen={showCopyModal}
          onClose={() => setShowCopyModal(false)}
        />
      )}

      {showCalendarModal && (
        <AddToCalendarModal
          isOpen={showCalendarModal}
          onClose={() => setShowCalendarModal(false)}
          place={{
            name: place.name,
            city: place.city,
            address: place.address,
            googleMapsUrl: place.googleMapsUrl,
            latitude: place.latitude,
            longitude: place.longitude,
            notes: place.notes,
          }}
        />
      )}

      {canEdit && showEditModal && (
        <EditPlaceModal
          place={place}
          occasionsList={
            occasionsList.length > 0
              ? occasionsList
              : Object.entries(occasionMap).map(([id, info]) => ({
                id,
                name: info.name,
                icon: info.icon,
              }))
          }
          availableTags={availableTags}
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          canReassignAuthor={isAdmin || isSpaceAdmin}
        />
      )}
    </article>
  );
}

export const PlaceCard = memo(PlaceCardComponent);
