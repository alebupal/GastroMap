"use client";

import { useState, useEffect, useRef, useMemo, memo } from "react";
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
import { useAppMode } from "@/lib/app-mode";
import { buildNativeMapUrl, isNativeAndroidPlatform } from "@/lib/app-capabilities";
import { safeExternalHref } from "@/lib/safe-url";
import { SITE_URL } from "@/lib/site-config";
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
  const bottomMargin = vw < 1024 ? 82 : 8;
  const left = Math.max(8, Math.min(rect.right - menuWidth, vw - menuWidth - 8));
  const spaceAbove = rect.top - 8;
  const spaceBelow = vh - rect.bottom - bottomMargin;
  const openAbove = preferAbove
    ? spaceAbove >= estimatedHeight || spaceAbove > spaceBelow
    : spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

  if (openAbove) {
    return {
      bottom: Math.max(bottomMargin, vh - rect.top + 6),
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

const PRICE_RANGE_STYLES: Record<string, string> = {
  "€": "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60",
  "€€": "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/60",
  "€€€": "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60",
  "€€€€": "bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800/60",
  "???": "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700",
};

const AVATAR_PALETTES = [
  "bg-orange-100 dark:bg-orange-950/80 text-orange-900 dark:text-orange-200 border-orange-200/70 dark:border-orange-800/60",
  "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200 border-emerald-200/70 dark:border-emerald-800/60",
  "bg-sky-100 dark:bg-sky-950/80 text-sky-900 dark:text-sky-200 border-sky-200/70 dark:border-sky-800/60",
  "bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 border-amber-200/70 dark:border-amber-800/60",
  "bg-rose-100 dark:bg-rose-950/80 text-rose-900 dark:text-rose-200 border-rose-200/70 dark:border-rose-800/60",
  "bg-violet-100 dark:bg-violet-950/80 text-violet-900 dark:text-violet-200 border-violet-200/70 dark:border-violet-800/60",
] as const;

function pickAvatarPalette(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
}

interface PlaceCardProps {
  place: PlaceWithDetails;
  currentUserId: string;
  isAdmin: boolean;
  occasionMap?: Record<string, { name: string; icon: string }>;
  occasionsList?: Array<{ id: string; name: string; icon: string }>;
  availableTags?: string[];
  onSelectOnMap?: () => void;
  onSelectPlaceId?: (placeId: string, targetKey?: string) => void;
  onHoverPlaceId?: (placeId: string | null) => void;
  onFilterOccasion?: (occId: string) => void;
  onFilterTag?: (tag: string) => void;
  onFilterCity?: (cityKey: string) => void;
  activeOccasions?: string[];
  activeTags?: string[];
  filterCityKey?: string;
  isCityFiltered?: boolean;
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
  gridMode?: boolean;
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
  onHoverPlaceId,
  onFilterOccasion,
  onFilterTag,
  onFilterCity,
  activeOccasions = [],
  activeTags = [],
  filterCityKey,
  isCityFiltered = false,
  isCompared = false,
  onToggleCompare,
  onToggleCompareId,
  onPersonalUpdate,
  availableSpaces = [],
  showSpaceBadge = false,
  isSpaceAdmin = false,
  isSelected = false,
  compact = false,
  gridMode = false,
  onFindNearby,
}: PlaceCardProps) {
  const { t } = useT();
  const { canSharePublicLinks } = useAppMode();
  const { toast } = useToast();
  const isDense = compact || gridMode;
  const isGridCompact = gridMode && compact;
  const primaryOccasion = place.occasions[0] ? occasionMap[place.occasions[0]] : undefined;
  const avatarPalette = pickAvatarPalette(place.occasions[0] || place.name);

  const allLocations = useMemo(() => {
    const base = [
      {
        id: "primary",
        label: place.city || null,
        address: place.address || null,
        city: place.city || null,
        country: place.country || null,
        latitude: place.latitude ?? null,
        longitude: place.longitude ?? null,
        googleMapsUrl: place.googleMapsUrl || null,
        isPrimary: true,
      },
    ];
    for (const loc of place.extraLocations || []) {
      base.push({
        id: loc.id,
        label: loc.label || loc.city || null,
        address: loc.address || null,
        city: loc.city || null,
        country: loc.country || null,
        latitude: loc.latitude ?? null,
        longitude: loc.longitude ?? null,
        googleMapsUrl: loc.googleMapsUrl || null,
        isPrimary: false,
      });
    }
    return base;
  }, [
    place.address,
    place.city,
    place.country,
    place.latitude,
    place.longitude,
    place.googleMapsUrl,
    place.extraLocations,
  ]);
  const mappableLocations = useMemo(
    () => allLocations.filter((loc) => loc.latitude != null && loc.longitude != null),
    [allLocations]
  );
  const [showBranches, setShowBranches] = useState(false);
  const [selectedBranchIdx, setSelectedBranchIdx] = useState(0);
  const safeBranchIdx = selectedBranchIdx < allLocations.length ? selectedBranchIdx : 0;
  const activeNavBranch = allLocations[safeBranchIdx] || allLocations[0];

  const locationContent = (
    <span className="truncate">
      {place.city && filterCityKey && onFilterCity ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onFilterCity(filterCityKey);
          }}
          title={t("cards.filter_by_city")}
          className={`hover:underline cursor-pointer ${
            isCityFiltered
              ? "font-bold text-orange-600 dark:text-orange-400"
              : "hover:text-orange-600 dark:hover:text-orange-400"
          }`}
        >
          {place.city}
        </button>
      ) : (
        place.city || ""
      )}
      {place.city && place.address ? " • " : ""}
      {place.address || ""}
    </span>
  );

  const branchesTogglePill =
    allLocations.length > 1 ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setShowBranches((prev) => !prev);
        }}
        title={t("cards.toggle_branches")}
        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-orange-100/90 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[10px] font-bold hover:bg-orange-200/80 dark:hover:bg-orange-900/70 transition cursor-pointer shrink-0"
      >
        <span>📍 {t("cards.branches_count", { count: allLocations.length })}</span>
        <span className="material-symbols-outlined text-[12px] leading-none">
          {showBranches ? "expand_less" : "expand_more"}
        </span>
      </button>
    ) : null;

  const branchesExpandedList =
    showBranches && allLocations.length > 1 ? (
      <div className="mt-1.5 p-2 rounded-xl bg-[#f8f9ff] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-1 text-[11px]">
        {allLocations.map((loc, idx) => {
          const branchMapsHref = getMapsHref(loc);
          const textToCopy = [loc.address, loc.city].filter(Boolean).join(", ");
          return (
            <div
              key={loc.id}
              className="flex items-center justify-between gap-2 py-0.5 border-b last:border-b-0 border-slate-200/60 dark:border-slate-700/50"
            >
              <div className="min-w-0 flex items-center gap-1.5">
                <span className="text-[10px] font-extrabold text-orange-600 dark:text-orange-400 shrink-0">
                  {idx + 1}.
                </span>
                <span className="truncate text-slate-700 dark:text-slate-200">
                  {[loc.city, loc.address].filter(Boolean).join(" • ") ||
                    `${loc.latitude?.toFixed(4)}, ${loc.longitude?.toFixed(4)}`}
                </span>
                {loc.isPrimary && (
                  <span className="px-1 py-0 rounded bg-slate-200/80 dark:bg-slate-700 text-[9px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                    {t("cards.branch_primary")}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {loc.latitude != null && loc.longitude != null && onSelectPlaceId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const key = loc.isPrimary ? place.id : `${place.id}::loc::${loc.id}`;
                      onSelectPlaceId(place.id, key);
                    }}
                    title={t("places.view_map")}
                    aria-label={t("places.view_map")}
                    className="p-1 rounded text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-slate-700 transition cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[13px] leading-none block">
                      explore
                    </span>
                  </button>
                )}
                {textToCopy && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyText(textToCopy).then((ok) => {
                        if (ok) toast(t("cards.address_copied"), { kind: "success" });
                      });
                    }}
                    title={t("cards.copy_address")}
                    aria-label={t("cards.copy_address")}
                    className="p-1 rounded text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-slate-700 transition cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[12px] leading-none block">
                      content_copy
                    </span>
                  </button>
                )}
                {branchMapsHref && safeExternalHref(branchMapsHref) && (
                  <a
                    href={safeExternalHref(branchMapsHref) || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-orange-600 dark:text-orange-400 hover:underline"
                  >
                    Maps ↗
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    ) : null;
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
  const [showNavigateMenu, setShowNavigateMenu] = useState(false);
  const [showMapBranchMenu, setShowMapBranchMenu] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const actionsBtnRef = useRef<HTMLButtonElement | null>(null);
  const navigateBtnRef = useRef<HTMLButtonElement | null>(null);
  const mapBtnRef = useRef<HTMLButtonElement | null>(null);
  const shareBtnRef = useRef<HTMLButtonElement | null>(null);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);
  const navigateMenuRef = useRef<HTMLDivElement | null>(null);
  const mapBranchMenuRef = useRef<HTMLDivElement | null>(null);
  const shareMenuRef = useRef<HTMLDivElement | null>(null);
  const [actionsMenuPos, setActionsMenuPos] = useState<FixedPopoverPosition | null>(null);
  const [navigateMenuPos, setNavigateMenuPos] = useState<FixedPopoverPosition | null>(null);
  const [mapBranchMenuPos, setMapBranchMenuPos] = useState<FixedPopoverPosition | null>(null);
  const [shareMenuPos, setShareMenuPos] = useState<FixedPopoverPosition | null>(null);

  useEffect(() => {
    if (!showActionsMenu && !showNavigateMenu && !showMapBranchMenu && !showShareMenu) return;
    const closeAll = () => {
      setShowActionsMenu(false);
      setShowNavigateMenu(false);
      setShowMapBranchMenu(false);
      setShowShareMenu(false);
    };
    const onScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (
        target &&
        (actionsMenuRef.current?.contains(target) ||
          navigateMenuRef.current?.contains(target) ||
          mapBranchMenuRef.current?.contains(target) ||
          shareMenuRef.current?.contains(target))
      ) {
        return;
      }
      closeAll();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAll();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", closeAll);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", closeAll);
    };
  }, [showActionsMenu, showNavigateMenu, showMapBranchMenu, showShareMenu]);
  const [showAllTags, setShowAllTags] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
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
    const footer = t("cards.shared_via_gastromap", { url: SITE_URL });
    return { text: `${parts.join(" — ")}\n${footer}`, mapsLink };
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
      onMouseEnter={() => onHoverPlaceId?.(place.id)}
      onMouseLeave={() => onHoverPlaceId?.(null)}
      className={`w-full ${gridMode ? "h-full" : ""} ${
        isGridCompact
          ? "px-2 py-1.5 sm:px-2.5 gap-1 rounded-xl"
          : gridMode
          ? "px-2.5 py-2 sm:px-3 gap-1.5 rounded-xl"
          : isDense
          ? "px-3 py-2 gap-1.5 rounded-xl"
          : "p-4 gap-3 rounded-2xl"
      } border border-l-[3.5px] gm-card-hover text-left flex flex-col justify-between shadow-sm hover:shadow-md relative ${
        closed
          ? "bg-slate-50/90 dark:bg-slate-900/60 opacity-85"
          : "bg-white dark:bg-slate-900"
      } ${
        isSelected
          ? "ring-2 ring-orange-500/50 border-orange-500 border-l-orange-500 shadow-md gm-focus-pulse"
          : closed
            ? "border-rose-200/80 dark:border-rose-900/50 border-l-rose-400 dark:border-l-rose-500"
            : personalStatus === "visited"
              ? "border-slate-200/80 dark:border-slate-800 border-l-orange-500 dark:border-l-orange-400"
              : personalStatus === "pending"
                ? "border-slate-200/80 dark:border-slate-800 border-l-amber-400 dark:border-l-amber-400"
                : "border-slate-200/80 dark:border-slate-800 border-l-slate-200 dark:border-l-slate-700"
      }`}
    >
      <div>
        {/* Cabecera de Tarjeta: Avatar iniciales + Nombre a la izquierda | Precio + Favorito + Menú a la derecha */}
        <div className="flex items-start justify-between gap-2">
          <div className={`flex items-center ${isDense ? "gap-2" : "gap-2.5"} min-w-0 flex-1`}>
            <div
              title={primaryOccasion?.name}
              className={`${
                gridMode ? "hidden sm:flex" : "flex"
              } ${
                isGridCompact
                  ? "w-6 h-6 rounded-md text-[11px]"
                  : isDense
                  ? "w-7 h-7 rounded-lg text-xs"
                  : "w-9 h-9 rounded-xl text-sm"
              } ${avatarPalette} font-bold items-center justify-center shrink-0 shadow-xs border`}
            >
              {primaryOccasion?.icon ? (
                <OccasionIcon
                  icon={primaryOccasion.icon}
                  msClassName={isGridCompact ? "text-[14px]" : isDense ? "text-[16px]" : "text-[20px]"}
                />
              ) : (
                place.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .map((w) => w.charAt(0))
                  .slice(0, 2)
                  .join("")
                  .toUpperCase() || "🍴"
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3
                  className={`font-bold ${
                    gridMode
                      ? isGridCompact
                        ? "text-[12.5px] sm:text-[13px] leading-tight line-clamp-2 sm:truncate"
                        : "text-[13px] sm:text-sm leading-tight line-clamp-2 sm:truncate"
                      : isDense
                      ? "text-sm leading-tight truncate"
                      : "text-[15px] sm:text-base leading-snug break-words"
                  } ${
                    closed
                      ? "line-through text-slate-500 dark:text-slate-400"
                      : "text-slate-900 dark:text-slate-100"
                  }`}
                >
                  {place.name}
                </h3>
                {gridMode && (
                  <span
                    className={`inline-flex sm:hidden rounded-full font-bold shadow-xs px-1.5 py-0 text-[9.5px] shrink-0 ${
                      PRICE_RANGE_STYLES[place.priceRange] || PRICE_RANGE_STYLES["???"]
                    }`}
                  >
                    {PRICE_RANGE_LABELS[place.priceRange] || place.priceRange}
                  </span>
                )}
                {closed && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                    ⚠️ {t("cards.closed_perm_badge")}
                  </span>
                )}
                {isRecentNew && !closed && !isDense && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 text-[9.5px] font-extrabold uppercase tracking-wider shrink-0">
                    {t("cards.new_badge")}
                  </span>
                )}
                {typeof place.distanceMeters === "number" && (() => {
                  const eta = getTravelTimeEstimates(place.distanceMeters);
                  return (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 font-semibold shrink-0 ${
                        isDense ? "px-1.5 py-0 text-[9.5px]" : "px-2 py-0.5 text-[10px]"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[11px] leading-none">near_me</span>
                      <span>
                        {place.distanceMeters < 1000
                          ? `${place.distanceMeters} m`
                          : `${(place.distanceMeters / 1000).toFixed(1)} km`}
                      </span>
                      {!isDense && (
                        <span className="opacity-85">
                          · {t("cards.eta_walk", { time: eta.walkText })} · {t("cards.eta_drive", { time: eta.driveText })}
                        </span>
                      )}
                    </span>
                  );
                })()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className={`${gridMode ? "hidden sm:inline-flex" : ""} rounded-full font-bold shadow-xs ${
                PRICE_RANGE_STYLES[place.priceRange] || PRICE_RANGE_STYLES["???"]
              } ${
                isGridCompact
                  ? "px-1.5 py-0 text-[9.5px]"
                  : isDense
                  ? "px-1.5 py-0.5 text-[10px]"
                  : "px-2 py-0.5 text-[11px]"
              }`}
            >
              {PRICE_RANGE_LABELS[place.priceRange] || place.priceRange}
            </span>
            <button
              type="button"
              onClick={handleToggleFavorite}
              className="text-slate-400 hover:text-red-500 p-1.5 -m-1 transition cursor-pointer hover:scale-110"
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
                  setShowNavigateMenu(false);
                  setShowMapBranchMenu(false);
                  setShowShareMenu(false);
                  const rect = actionsBtnRef.current?.getBoundingClientRect();
                  if (rect) {
                    setActionsMenuPos(computeFixedPopoverPosition(rect, 224, 340, false));
                  }
                  setShowActionsMenu(true);
                }}
                aria-label={t("common.actions")}
                aria-expanded={showActionsMenu}
                title={t("common.actions")}
                className={`p-1.5 -m-0.5 rounded-full transition cursor-pointer active:scale-95 ${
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
                    ref={actionsMenuRef}
                    style={{
                      top: actionsMenuPos.top,
                      bottom: actionsMenuPos.bottom,
                      left: actionsMenuPos.left,
                    }}
                    className="fixed w-56 max-h-[75dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 shadow-2xl z-[1250] p-1.5 gm-popover-in text-left"
                  >
                    <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {t("cards.menu_group_organize")}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowActionsMenu(false);
                        setShowComments(!showComments);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-base leading-none text-slate-500 shrink-0">chat_bubble_outline</span>
                        <span className="whitespace-nowrap truncate">{t("cards.comments")}</span>
                      </span>
                      {commentsCount > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-extrabold inline-flex items-center justify-center leading-none">
                          {commentsCount}
                        </span>
                      )}
                    </button>
                    {(onToggleCompareId || onToggleCompare) && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowActionsMenu(false);
                          if (onToggleCompareId) onToggleCompareId(place.id);
                          else onToggleCompare?.();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                      >
                        <span className={`material-symbols-outlined text-base leading-none shrink-0 ${isCompared ? "text-orange-600" : "text-slate-500"}`}>
                          compare_arrows
                        </span>
                        <span className="whitespace-nowrap truncate">
                          {isCompared ? t("places.remove_compare") : t("cards.compare")}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowActionsMenu(false);
                        setShowAddToListModal(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none text-orange-600 shrink-0">bookmark_add</span>
                      <span className="whitespace-nowrap truncate">{t("lists.save_to_list_action")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowActionsMenu(false);
                        setShowCalendarModal(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none text-indigo-600 dark:text-indigo-400 shrink-0">calendar_add_on</span>
                      <span className="whitespace-nowrap truncate">{t("calendar.add_btn")}</span>
                    </button>
                    {canCopyToOtherSpace && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowActionsMenu(false);
                          setShowCopyModal(true);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                      >
                        <span className="material-symbols-outlined text-base leading-none text-orange-600 shrink-0">library_add</span>
                        <span className="whitespace-nowrap truncate">{t("spaces.copy_to_space_menu")}</span>
                      </button>
                    )}

                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {t("cards.menu_group_explore")}
                    </div>
                    {(onToggleCompareId || onToggleCompare) && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowActionsMenu(false);
                          if (onToggleCompareId) onToggleCompareId(place.id);
                          else onToggleCompare?.();
                        }}
                        className={`sm:hidden w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer text-left ${
                          isCompared
                            ? "text-orange-600 dark:text-orange-400 bg-orange-50/70 dark:bg-orange-950/40"
                            : "text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800"
                        }`}
                      >
                        <span className="material-symbols-outlined text-base leading-none shrink-0">compare_arrows</span>
                        <span className="whitespace-nowrap truncate">
                          {isCompared ? t("places.remove_compare") : t("places.add_compare")}
                        </span>
                      </button>
                    )}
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
                        className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition cursor-pointer text-left"
                      >
                        <span className="material-symbols-outlined text-base leading-none shrink-0">radar</span>
                        <span className="whitespace-nowrap truncate">{t("cards.find_nearby")}</span>
                      </button>
                    )}
                    <a
                      href={getGoogleSearchHref(place.name, place.city)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShowActionsMenu(false)}
                      className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none text-orange-600 shrink-0">travel_explore</span>
                      <span className="whitespace-nowrap truncate">{t("cards.search_google")}</span>
                    </a>

                    {(canEdit || canDelete) && (
                      <>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          {t("cards.menu_group_manage")}
                        </div>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setShowActionsMenu(false);
                                setShowEditModal(true);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                            >
                              <span className="material-symbols-outlined text-base leading-none text-orange-600 shrink-0">edit</span>
                              <span className="whitespace-nowrap truncate">{t("common.edit")}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowActionsMenu(false);
                                handleToggleClosed();
                              }}
                              className={`w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer text-left ${
                                closed
                                  ? "text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                  : "text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                              }`}
                            >
                              <span className="material-symbols-outlined text-base leading-none shrink-0">
                                {closed ? "storefront" : "store_mall_directory"}
                              </span>
                              <span className="whitespace-nowrap truncate">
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
                            className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer disabled:opacity-40 text-left"
                          >
                            <span className="material-symbols-outlined text-base leading-none shrink-0">delete</span>
                            <span className="whitespace-nowrap truncate">{t("common.delete")}</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </>,
                document.body
              )}
            </div>
          </div>
        </div>

        {gridMode ? (
          <>
            {(place.city || place.address || showSpaceBadge || allLocations.length > 1) && (
              <>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 min-w-0 overflow-hidden">
                {(place.city || place.address) && (
                  <span className="inline-flex items-center gap-0.5 min-w-0 truncate flex-1">
                    <span className="material-symbols-outlined text-[13px] text-orange-600 leading-none shrink-0">
                      location_on
                    </span>
                    {locationContent}
                  </span>
                )}
                {branchesTogglePill}
                {showSpaceBadge && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 font-bold text-[9.5px] shrink-0">
                    <span>{place.groupId ? place.groupIcon || "🍻" : "🏠"}</span>
                    <span className="truncate max-w-[70px]">{place.groupId ? place.groupName || "Grupo" : t("spaces.personal_map")}</span>
                  </span>
                )}
              </div>
              {branchesExpandedList}
              </>
            )}
            {!compact && (place.occasions.length > 0 || place.tags.length > 0) && (
              <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                {place.occasions.slice(0, 3).map((occId) => {
                  const info = occasionMap[occId] || { name: occId, icon: "🏷️" };
                  const isOccActive = activeOccasions.includes(occId);
                  const occCls = `inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full font-semibold text-[10px] transition ${
                    isOccActive
                      ? "bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 ring-1 ring-orange-400/70"
                      : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-orange-50 dark:hover:bg-slate-700"
                  }`;
                  return onFilterOccasion ? (
                    <button
                      key={occId}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onFilterOccasion(occId);
                      }}
                      title={t("cards.filter_by_occasion")}
                      className={`${occCls} cursor-pointer`}
                    >
                      <OccasionIcon icon={info.icon} msClassName="text-[11px]" />
                      <span>{info.name}</span>
                    </button>
                  ) : (
                    <span key={occId} className={occCls}>
                      <OccasionIcon icon={info.icon} msClassName="text-[11px]" />
                      <span>{info.name}</span>
                    </span>
                  );
                })}
                {place.occasions.length > 3 && (
                  <span className="text-[10px] font-bold text-slate-400">
                    +{place.occasions.length - 3}
                  </span>
                )}
                {(showAllTags ? place.tags : place.tags.slice(0, 4)).map((tg) => {
                  const isTagActive = activeTags.includes(tg);
                  const tagCls = `px-1.5 py-0.5 rounded-md text-[10px] transition ${
                    isTagActive
                      ? "bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 font-bold ring-1 ring-orange-400/70"
                      : "bg-slate-100/80 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-medium hover:bg-orange-50 hover:text-orange-600 dark:hover:bg-slate-700"
                  }`;
                  return onFilterTag ? (
                    <button
                      key={tg}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onFilterTag(tg);
                      }}
                      title={t("cards.filter_by_tag")}
                      className={`${tagCls} cursor-pointer`}
                    >
                      #{tg}
                    </button>
                  ) : (
                    <span key={tg} className={tagCls}>
                      #{tg}
                    </span>
                  );
                })}
                {place.tags.length > 4 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowAllTags((prev) => !prev);
                    }}
                    className="px-1.5 py-0.5 rounded-md bg-orange-50/80 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-950/70 text-[10px] font-bold transition cursor-pointer"
                  >
                    {showAllTags
                      ? t("assistant.show_less")
                      : t("assistant.more_tags", { count: place.tags.length - 4 })}
                  </button>
                )}
              </div>
            )}
            {place.dishes && place.dishes.length > 0 && (
              <div className="mt-1.5 mb-1 flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowComments(true);
                  }}
                  className="inline-flex items-center gap-1 pl-2 pr-1.5 py-0.5 rounded-full bg-orange-50/90 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60 text-slate-800 dark:text-slate-100 hover:bg-orange-100 dark:hover:bg-orange-950/70 text-[10.5px] font-bold transition cursor-pointer max-w-full"
                  title={t("dishes.title")}
                >
                  <span
                    className="material-symbols-outlined text-orange-600 dark:text-orange-400 leading-none shrink-0"
                    style={{ fontSize: "13px" }}
                  >
                    restaurant_menu
                  </span>
                  <span className="truncate max-w-[160px]">{place.dishes[0].name}</span>
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-orange-600 text-white text-[9.5px] font-extrabold leading-none shrink-0">
                    <span
                      className="material-symbols-outlined leading-none"
                      style={{ fontSize: "10px", fontVariationSettings: "'FILL' 1" }}
                    >
                      thumb_up
                    </span>
                    <span>{place.dishes[0].votesCount}</span>
                  </span>
                  {place.dishes.length > 1 && (
                    <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      +{place.dishes.length - 1}
                    </span>
                  )}
                </button>
              </div>
            )}
            {!compact && place.notes && (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 italic line-clamp-2">
                «{place.notes}»
              </p>
            )}
          </>
        ) : compact ? (
          (place.city || place.address || showSpaceBadge || place.occasions.length > 0 || allLocations.length > 1) && (
            <>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 min-w-0 overflow-hidden">
              {(place.city || place.address) && (
                <span className="inline-flex items-center gap-0.5 min-w-0 truncate flex-1">
                  <span className="material-symbols-outlined text-[13px] text-orange-600 leading-none shrink-0">
                    location_on
                  </span>
                  {locationContent}
                </span>
              )}
              {branchesTogglePill}
              {showSpaceBadge && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 font-bold text-[9.5px] shrink-0">
                  <span>{place.groupId ? place.groupIcon || "🍻" : "🏠"}</span>
                  <span className="truncate max-w-[75px]">{place.groupId ? place.groupName || "Grupo" : t("spaces.personal_map")}</span>
                </span>
              )}
              {place.occasions.slice(0, 2).map((occId) => {
                const info = occasionMap[occId] || { name: occId, icon: "🏷️" };
                const isOccActive = activeOccasions.includes(occId);
                const occCls = `hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0 rounded-full font-semibold text-[10px] shrink-0 transition ${
                  isOccActive
                    ? "bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 ring-1 ring-orange-400/70"
                    : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-orange-50 dark:hover:bg-slate-700"
                }`;
                return onFilterOccasion ? (
                  <button
                    key={occId}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onFilterOccasion(occId);
                    }}
                    title={t("cards.filter_by_occasion")}
                    className={`${occCls} cursor-pointer`}
                  >
                    <OccasionIcon icon={info.icon} msClassName="text-[11px]" />
                    <span>{info.name}</span>
                  </button>
                ) : (
                  <span key={occId} className={occCls}>
                    <OccasionIcon icon={info.icon} msClassName="text-[11px]" />
                    <span>{info.name}</span>
                  </span>
                );
              })}
              {place.occasions.length > 2 && (
                <span className="hidden sm:inline text-[10px] font-bold text-slate-400 shrink-0">
                  +{place.occasions.length - 2}
                </span>
              )}
            </div>
            {branchesExpandedList}
            </>
          )
        ) : (
          <>
        {/* Ubicación a ancho completo para que nunca se corte en móvil */}
        {(place.city || place.address || allLocations.length > 1) && (
          <div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex items-center gap-1 min-w-0 flex-wrap sm:flex-nowrap">
            <span className="material-symbols-outlined text-sm text-orange-600 leading-none shrink-0">location_on</span>
            {locationContent}
            {branchesTogglePill}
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
              className="p-1.5 -m-1 rounded text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
              title={t("cards.copy_address")}
              aria-label={t("cards.copy_address")}
            >
              <span className="material-symbols-outlined text-[13px] leading-none block">
                {copiedAddress ? "check" : "content_copy"}
              </span>
            </button>
          </div>
          {branchesExpandedList}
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
              const isOccActive = activeOccasions.includes(occId);
              const occCls = `inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold text-[11px] transition ${
                isOccActive
                  ? "bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 ring-1 ring-orange-400/70"
                  : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-orange-50 dark:hover:bg-slate-700"
              }`;
              return onFilterOccasion ? (
                <button
                  key={occId}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFilterOccasion(occId);
                  }}
                  title={t("cards.filter_by_occasion")}
                  className={`${occCls} cursor-pointer`}
                >
                  <OccasionIcon icon={info.icon} msClassName="text-[13px]" />
                  <span>{info.name}</span>
                </button>
              ) : (
                <span key={occId} className={occCls}>
                  <OccasionIcon icon={info.icon} msClassName="text-[13px]" />
                  <span>{info.name}</span>
                </span>
              );
            })}
            {(showAllTags || showDetails ? place.tags : place.tags.slice(0, 2)).map((tg) => {
              const isTagActive = activeTags.includes(tg);
              const tagCls = `px-1.5 py-0.5 rounded-md text-[11px] transition ${
                isTagActive
                  ? "bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 font-bold ring-1 ring-orange-400/70"
                  : "bg-slate-100/80 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-medium hover:bg-orange-50 hover:text-orange-600 dark:hover:bg-slate-700"
              }`;
              return onFilterTag ? (
                <button
                  key={tg}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFilterTag(tg);
                  }}
                  title={t("cards.filter_by_tag")}
                  className={`${tagCls} cursor-pointer`}
                >
                  #{tg}
                </button>
              ) : (
                <span key={tg} className={tagCls}>
                  #{tg}
                </span>
              );
            })}
            {!showDetails && place.tags.length > 2 && (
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
                  : t("assistant.more_tags", { count: place.tags.length - 2 })}
              </button>
            )}
          </div>
        )}

        {/* Detalles secundarios (plato estrella, notas públicas y privadas): ocultos por defecto para una tarjeta más limpia */}
        {(Boolean(place.notes) || Boolean(privateNotes) || (place.dishes && place.dishes.length > 0)) && (
          <div className="mt-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowDetails((prev) => !prev);
              }}
              className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-orange-600 dark:hover:text-orange-400 transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px] leading-none">
                {showDetails ? "expand_less" : "expand_more"}
              </span>
              <span>{showDetails ? t("cards.hide_details") : t("cards.show_details")}</span>
            </button>
          </div>
        )}

        {showDetails && (
          <>
        {/* Plato estrella («Qué pedir») */}
        {place.dishes && place.dishes.length > 0 && (
          <div className="mt-1.5 mb-2.5 flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowComments(true);
              }}
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-orange-50/90 dark:bg-orange-950/40 border border-orange-200/80 dark:border-orange-800/60 text-slate-800 dark:text-slate-100 hover:bg-orange-100 dark:hover:bg-orange-950/70 text-[11px] font-bold transition cursor-pointer max-w-full"
              title={t("dishes.title")}
            >
              <span
                className="material-symbols-outlined text-orange-600 dark:text-orange-400 leading-none shrink-0"
                style={{ fontSize: "14px" }}
              >
                restaurant_menu
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-orange-700 dark:text-orange-300 shrink-0">
                {t("dishes.title")}:
              </span>
              <span className="truncate max-w-[180px] sm:max-w-[230px]">{place.dishes[0].name}</span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-extrabold leading-none shrink-0">
                <span
                  className="material-symbols-outlined leading-none"
                  style={{ fontSize: "11px", fontVariationSettings: "'FILL' 1" }}
                >
                  thumb_up
                </span>
                <span>{place.dishes[0].votesCount}</span>
              </span>
              {place.dishes.length > 1 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 leading-none shrink-0">
                  +{place.dishes.length - 1} {t("dishes.more_short")}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Notas públicas del creador */}
        {place.notes && (
          <p className="mt-2 text-xs text-slate-700 dark:text-slate-300 italic bg-amber-50/60 dark:bg-slate-800/40 p-2.5 rounded-xl border-l-2 border-orange-500/80">
            «<LinkifiedText text={place.notes} />»
          </p>
        )}

        {/* Notas privadas personales (solo visibles por el usuario logueado) */}
        {privateNotes && (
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
          </>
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
          </>
        )}
      </div>

      {/* Pie de tarjeta: en modos densos (compact/grid) 1 fila con micro-píldoras de estado + iconos de acción */}
      <div
        className={`${
          isGridCompact
            ? "mt-auto pt-1 flex flex-wrap items-center justify-between gap-1.5 gap-y-1"
            : isDense
            ? `${gridMode ? "mt-auto flex-wrap gap-y-1 " : ""}pt-1.5 flex items-center justify-between gap-2`
            : "pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2"
        } border-t border-slate-100 dark:border-slate-800/60 text-[11px] text-slate-500 dark:text-slate-400`}
      >
        {isDense ? (
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => handleStatusChange("pending")}
              title={personalStatus === "pending" ? t("places.remove_pending") : t("places.add_pending")}
              aria-label={personalStatus === "pending" ? t("places.remove_pending") : t("places.add_pending")}
              className={`inline-flex items-center gap-1 ${
                gridMode ? "px-1.5 py-1" : "px-2 py-1"
              } rounded-lg text-[10.5px] font-bold transition cursor-pointer shrink-0 ${
                personalStatus === "pending"
                  ? "bg-[#fea619] text-[#2a1700] shadow-xs"
                  : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <span className="material-symbols-outlined text-[13px] leading-none">schedule</span>
              {!gridMode && <span className="hidden sm:inline">{t("cards.pending")}</span>}
            </button>
            <button
              type="button"
              onClick={() => handleStatusChange("visited")}
              title={personalStatus === "visited" ? t("places.remove_visited") : t("places.mark_visited")}
              aria-label={personalStatus === "visited" ? t("places.remove_visited") : t("places.mark_visited")}
              className={`inline-flex items-center gap-1 ${
                gridMode ? "px-1.5 py-1" : "px-2 py-1"
              } rounded-lg text-[10.5px] font-bold transition cursor-pointer shrink-0 ${
                personalStatus === "visited"
                  ? "bg-orange-600 text-white shadow-xs"
                  : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <span
                className={`material-symbols-outlined text-[13px] leading-none ${
                  personalStatus === "visited" ? "text-white" : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                check_circle
              </span>
              {!gridMode && <span className="hidden sm:inline">{t("cards.visited")}</span>}
            </button>
            <button
              type="button"
              onClick={() => setShowNotesModal(true)}
              title={t("help.tip_my_note")}
              aria-label={t("cards.add_note_tooltip")}
              className={`inline-flex items-center gap-1 ${
                gridMode ? "px-1.5 py-1" : "px-2 py-1"
              } rounded-lg text-[10.5px] font-bold transition cursor-pointer shrink-0 ${
                rating !== null
                  ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60"
                  : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <span
                className="material-symbols-outlined text-[13px] leading-none text-amber-500"
                style={rating !== null ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                star
              </span>
              {gridMode ? (
                rating !== null && <span>{rating}</span>
              ) : (
                <span>{rating !== null ? `${rating}/10` : t("cards.private_note")}</span>
              )}
            </button>
            {place.groupId && (place.groupRatingsCount || 0) >= 2 && place.groupRatingAvg != null && (
              <span
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 text-[10px] font-bold shrink-0"
                title={t("cards.group_pulse_rating", {
                  avg: place.groupRatingAvg.toFixed(1),
                  count: place.groupRatingsCount || 0,
                })}
              >
                ★ {place.groupRatingAvg.toFixed(1)}
              </span>
            )}
          </div>
        ) : (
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
        )}

        <div
          className={`flex items-center ${
            isDense
              ? "justify-end gap-0.5 shrink-0"
              : "justify-between sm:justify-end gap-1 sm:gap-1.5 sm:flex-wrap w-full sm:w-auto"
          }`}
        >
          {/* Botón de comentarios siempre visible para añadir uno rápido */}
          <button
            type="button"
            onClick={() => setShowComments(!showComments)}
            aria-label={commentsCount > 0 ? `${t("cards.comments")} (${commentsCount})` : t("cards.comments")}
            className={`transition cursor-pointer whitespace-nowrap ${
              isDense
                ? "inline-flex items-center gap-0.5 p-1 rounded-lg hover:text-orange-600 hover:bg-[#f2f3ff] dark:hover:bg-slate-800/80"
                : "flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 hover:text-orange-600 hover:bg-[#f2f3ff] dark:hover:bg-slate-800/80 sm:hover:bg-transparent py-1.5 sm:py-0.5 px-0.5 sm:px-1 rounded-xl"
            }`}
            title={commentsCount > 0 ? `${t("cards.comments")} (${commentsCount})` : t("cards.comments")}
          >
            <span className="relative inline-flex items-center justify-center">
              <span
                className={`material-symbols-outlined text-[16px] sm:text-sm leading-none ${
                  isDense && commentsCount > 0 ? "text-orange-600 dark:text-orange-400" : ""
                }`}
              >
                chat_bubble_outline
              </span>
              {commentsCount > 0 && (
                <span
                  className={
                    isDense
                      ? "absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-orange-600 text-white text-[8.5px] font-extrabold flex items-center justify-center leading-none shadow-xs"
                      : "sm:hidden absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-orange-600 text-white text-[9px] font-extrabold flex items-center justify-center leading-none shadow-xs"
                  }
                >
                  {commentsCount}
                </span>
              )}
            </span>
            {!isDense && (
              <span className="text-[9.5px] sm:text-[11px] leading-tight">
                <span className="sm:hidden">{t("cards.comments")}</span>
                <span className="hidden sm:inline">
                  {commentsCount > 0 ? `${t("cards.comments")} (${commentsCount})` : t("cards.comments")}
                </span>
              </span>
            )}
          </button>

          {/* Comparar inline solo si está seleccionado para comparar (si no, en el menú ⋯) */}
          {isCompared && (onToggleCompareId || onToggleCompare) && (
            <button
              type="button"
              onClick={() => (onToggleCompareId ? onToggleCompareId(place.id) : onToggleCompare?.())}
              aria-pressed={isCompared}
              aria-label={t("places.remove_compare")}
              title={t("places.remove_compare")}
              className="flex flex-row items-center justify-center gap-1 rounded-full py-0.5 px-2 bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800/60 font-bold transition cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px] sm:text-sm leading-none">compare_arrows</span>
              <span className={isDense ? "hidden" : "text-[9.5px] sm:text-[11px] leading-tight"}>
                {t("cards.compare")}
              </span>
            </button>
          )}

          {(hasCoords || mappableLocations.length > 0) && (onSelectPlaceId || onSelectOnMap) && (
            <div className="relative">
              <button
                ref={mapBtnRef}
                onClick={() => {
                  if (mappableLocations.length > 1 && onSelectPlaceId) {
                    if (showMapBranchMenu) {
                      setShowMapBranchMenu(false);
                      return;
                    }
                    setShowActionsMenu(false);
                    setShowNavigateMenu(false);
                    setShowShareMenu(false);
                    const rect = mapBtnRef.current?.getBoundingClientRect();
                    if (rect) {
                      const estimatedHeight = Math.min(320, 96 + mappableLocations.length * 46);
                      setMapBranchMenuPos(
                        computeFixedPopoverPosition(rect, 272, estimatedHeight, true)
                      );
                    }
                    setShowMapBranchMenu(true);
                    return;
                  }

                  if (onSelectPlaceId) {
                    const onlyBranch = mappableLocations[0];
                    const targetKey =
                      onlyBranch && !onlyBranch.isPrimary
                        ? `${place.id}::loc::${onlyBranch.id}`
                        : place.id;
                    onSelectPlaceId(place.id, targetKey);
                  } else {
                    onSelectOnMap?.();
                  }
                }}
                type="button"
                aria-label={t("places.view_map")}
                aria-expanded={mappableLocations.length > 1 ? showMapBranchMenu : undefined}
                className={`group text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 font-bold cursor-pointer whitespace-nowrap transition ${
                  isDense
                    ? "inline-flex items-center justify-center p-1 rounded-lg hover:bg-orange-50 dark:hover:bg-orange-950/40"
                    : "flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 hover:bg-orange-50 dark:hover:bg-orange-950/40 sm:hover:bg-transparent py-1.5 sm:py-0.5 px-0.5 sm:px-1 rounded-xl"
                }`}
                title={t("places.view_map")}
              >
                <span className="material-symbols-outlined text-[16px] sm:text-sm leading-none no-underline">explore</span>
                <span className={isDense ? "hidden" : "text-[9.5px] sm:text-[11px] leading-tight group-hover:underline underline-offset-2"}>
                  {t("places.view_map")}
                </span>
              </button>

              {showMapBranchMenu &&
                mapBranchMenuPos &&
                mappableLocations.length > 1 &&
                onSelectPlaceId &&
                typeof document !== "undefined" &&
                createPortal(
                  <>
                    <div
                      className="fixed inset-0 z-[9998]"
                      onClick={() => setShowMapBranchMenu(false)}
                    />
                    <div
                      ref={mapBranchMenuRef}
                      style={{
                        position: "fixed",
                        top: mapBranchMenuPos.top,
                        bottom: mapBranchMenuPos.bottom,
                        left: mapBranchMenuPos.left,
                      }}
                      className="w-[272px] max-h-[320px] overflow-y-auto z-[9999] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-1.5 space-y-0.5"
                    >
                      <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center justify-between gap-2">
                        <span>{t("cards.map_pick_branch_title")}</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 font-extrabold">
                          {mappableLocations.length}
                        </span>
                      </div>

                      {mappableLocations.map((loc, idx) => {
                        const targetKey = loc.isPrimary
                          ? place.id
                          : `${place.id}::loc::${loc.id}`;
                        const branchLabel =
                          [loc.city, loc.address].filter(Boolean).join(" • ") ||
                          `${loc.latitude?.toFixed(4)}, ${loc.longitude?.toFixed(4)}`;
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => {
                              setShowMapBranchMenu(false);
                              onSelectPlaceId(place.id, targetKey);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-orange-50/80 dark:hover:bg-slate-800 transition cursor-pointer"
                          >
                            <span className="w-4 h-4 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 text-[10px] font-extrabold inline-flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="min-w-0 flex-1 truncate font-medium">
                              {branchLabel}
                            </span>
                            {loc.isPrimary && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                                {t("cards.branch_primary")}
                              </span>
                            )}
                          </button>
                        );
                      })}

                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                      <button
                        type="button"
                        onClick={() => {
                          setShowMapBranchMenu(false);
                          onSelectPlaceId(place.id, `${place.id}::all`);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/40 transition cursor-pointer text-left"
                      >
                        <span className="material-symbols-outlined text-base leading-none shrink-0">
                          zoom_out_map
                        </span>
                        <span className="truncate">
                          {t("cards.map_all_branches", { count: mappableLocations.length })}
                        </span>
                      </button>
                    </div>
                  </>,
                  document.body
                )}
            </div>
          )}

          {(() => {
            const effectiveMapsHref = getMapsHref(activeNavBranch);
            const branchHasCoords =
              activeNavBranch.latitude != null && activeNavBranch.longitude != null;
            if (!effectiveMapsHref && !branchHasCoords && !hasCoords) return null;
            return (
              <div className="relative">
                <button
                  ref={navigateBtnRef}
                  type="button"
                  onClick={() => {
                    if (showNavigateMenu) {
                      setShowNavigateMenu(false);
                      return;
                    }
                    setShowActionsMenu(false);
                    setShowMapBranchMenu(false);
                    setShowShareMenu(false);
                    const rect = navigateBtnRef.current?.getBoundingClientRect();
                    if (rect) {
                      setNavigateMenuPos(computeFixedPopoverPosition(rect, 240, 260, true));
                    }
                    setShowNavigateMenu(true);
                  }}
                  aria-label={`${t("cards.menu_group_navigate")}: ${place.name}`}
                  aria-expanded={showNavigateMenu}
                  title={t("cards.menu_group_navigate")}
                  className={`font-medium transition cursor-pointer whitespace-nowrap active:scale-95 ${
                    isDense
                      ? `inline-flex items-center justify-center p-1 rounded-lg ${
                          showNavigateMenu
                            ? "text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40"
                            : "hover:text-orange-600 hover:bg-[#f2f3ff] dark:hover:bg-slate-800/80"
                        }`
                      : `flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 py-1.5 sm:py-0.5 px-0.5 sm:px-1 rounded-xl ${
                          showNavigateMenu
                            ? "text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 sm:bg-transparent font-bold"
                            : "hover:text-orange-600 hover:bg-[#f2f3ff] dark:hover:bg-slate-800/80 sm:hover:bg-transparent"
                        }`
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px] sm:text-sm leading-none">directions</span>
                  <span className={isDense ? "hidden" : "text-[9.5px] sm:text-[11px] leading-tight"}>
                    <span className="sm:hidden">{t("cards.navigate_short")}</span>
                    <span className="hidden sm:inline">{t("cards.menu_group_navigate")}</span>
                  </span>
                </button>

                {showNavigateMenu && navigateMenuPos && typeof document !== "undefined" &&
                  createPortal(
                  <>
                    <div
                      className="fixed inset-0 z-[1240]"
                      onClick={() => setShowNavigateMenu(false)}
                    />
                    <div
                      ref={navigateMenuRef}
                      style={{
                        top: navigateMenuPos.top,
                        bottom: navigateMenuPos.bottom,
                        left: navigateMenuPos.left,
                      }}
                      className="fixed w-60 max-h-[75dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 shadow-2xl z-[1250] p-1.5 gm-popover-in text-left"
                    >
                      <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        {t("cards.menu_group_navigate")}
                      </div>
                      {allLocations.length > 1 && (
                        <div className="px-2 py-1 space-y-1">
                          {allLocations.map((loc, idx) => (
                            <button
                              key={loc.id}
                              type="button"
                              onClick={() => setSelectedBranchIdx(idx)}
                              className={`w-full px-2 py-1 rounded-lg text-[11px] font-semibold text-left truncate transition cursor-pointer ${
                                safeBranchIdx === idx
                                  ? "bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-200 font-bold"
                                  : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                              }`}
                            >
                              {idx + 1}. {loc.address || loc.city || t("cards.branch_primary")}
                            </button>
                          ))}
                        </div>
                      )}
                      {effectiveMapsHref && (
                        <a
                          href={
                            safeExternalHref(
                              buildNativeMapUrl({
                                latitude: activeNavBranch.latitude,
                                longitude: activeNavBranch.longitude,
                                name: place.name,
                                fallbackUrl: effectiveMapsHref,
                              }) || effectiveMapsHref
                            ) || undefined
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setShowNavigateMenu(false)}
                          className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition text-left"
                        >
                          <span className="material-symbols-outlined text-base leading-none text-emerald-600 dark:text-emerald-400 shrink-0">open_in_new</span>
                          <span className="whitespace-nowrap truncate">{t("cards.open_google_maps")}</span>
                        </a>
                      )}
                      {branchHasCoords && (
                        <>
                          {!isNativeAndroidPlatform() && (
                            <a
                              href={
                                safeExternalHref(
                                  `https://maps.apple.com/?ll=${activeNavBranch.latitude},${activeNavBranch.longitude}&q=${encodeURIComponent(place.name)}`
                                ) || undefined
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setShowNavigateMenu(false)}
                              className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition text-left"
                            >
                              <span className="material-symbols-outlined text-base leading-none text-blue-600 shrink-0">explore</span>
                              <span className="whitespace-nowrap truncate">{t("cards.apple_maps")}</span>
                            </a>
                          )}
                          <a
                            href={
                              safeExternalHref(
                                `https://waze.com/ul?ll=${activeNavBranch.latitude},${activeNavBranch.longitude}&navigate=yes`
                              ) || undefined
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setShowNavigateMenu(false)}
                            className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition text-left"
                          >
                            <span className="material-symbols-outlined text-base leading-none text-sky-500 shrink-0">directions_car</span>
                            <span className="whitespace-nowrap truncate">{t("cards.open_waze")}</span>
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              setShowNavigateMenu(false);
                              const ok = await copyText(
                                `${activeNavBranch.latitude}, ${activeNavBranch.longitude}`
                              );
                              if (ok) toast(t("cards.coords_copied_toast"), { kind: "success" });
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                          >
                            <span className="material-symbols-outlined text-base leading-none text-slate-500 shrink-0">pin_drop</span>
                            <span className="whitespace-nowrap truncate">{t("cards.copy_coords")}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </>,
                  document.body
                )}
              </div>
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
                setShowNavigateMenu(false);
                setShowMapBranchMenu(false);
                const rect = shareBtnRef.current?.getBoundingClientRect();
                if (rect) {
                  setShareMenuPos(computeFixedPopoverPosition(rect, 224, 210, true));
                }
                setShowShareMenu(true);
              }}
              aria-label={t("cards.copy_place_tooltip")}
              aria-expanded={showShareMenu}
              title={t("cards.copy_place_tooltip")}
              className={`transition cursor-pointer active:scale-95 ${
                isDense
                  ? `inline-flex items-center justify-center p-1 rounded-lg ${
                      copiedPlace
                        ? "text-emerald-600 dark:text-emerald-400"
                        : showShareMenu
                        ? "text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40"
                        : "hover:text-orange-600 hover:bg-[#f2f3ff] dark:hover:bg-slate-800/80"
                    }`
                  : `flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 py-1.5 sm:py-0.5 px-1 rounded-xl ${
                      copiedPlace
                        ? "text-emerald-600 dark:text-emerald-400 font-bold"
                        : showShareMenu
                        ? "text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 sm:bg-transparent font-bold"
                        : "hover:text-orange-600 hover:bg-[#f2f3ff] dark:hover:bg-slate-800/80 sm:hover:bg-transparent"
                    }`
              }`}
            >
              <span
                key={copiedPlace ? "copy-ok" : "copy-idle"}
                className={`material-symbols-outlined text-[16px] sm:text-sm leading-none ${copiedPlace ? "gm-pop" : ""}`}
              >
                {copiedPlace ? "check" : "share"}
              </span>
              <span className={isDense ? "hidden" : "text-[9.5px] sm:text-[11px] leading-tight"}>
                {t("cards.copy_place")}
              </span>
            </button>

            {showShareMenu && shareMenuPos && typeof document !== "undefined" &&
              createPortal(
              <>
                <div
                  className="fixed inset-0 z-[1240]"
                  onClick={() => setShowShareMenu(false)}
                />
                <div
                  ref={shareMenuRef}
                  style={{
                    top: shareMenuPos.top,
                    bottom: shareMenuPos.bottom,
                    left: shareMenuPos.left,
                  }}
                  className="fixed w-56 max-h-[75dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 shadow-2xl z-[1250] p-1.5 gm-popover-in text-left"
                >
                  <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {t("cards.menu_group_share")}
                  </div>
                  <button
                    type="button"
                    onClick={handleWhatsAppShare}
                    className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-base leading-none shrink-0">chat</span>
                    <span className="whitespace-nowrap truncate">{t("cards.share_whatsapp")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleInstagramShare}
                    className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-pink-600 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/50 transition cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-base leading-none shrink-0">photo_camera</span>
                    <span className="whitespace-nowrap truncate">{t("cards.share_instagram")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setShowShareMenu(false);
                      const firstOcc = place.occasions[0] ? occasionMap[place.occasions[0]]?.name : undefined;
                      const { downloadPlaceShareCardPng } = await import("@/lib/share-card-image");
                      await downloadPlaceShareCardPng(
                        {
                          name: place.name,
                          city: place.city,
                          country: place.country,
                          address: place.address,
                          priceRange: place.priceRange,
                          rating,
                          notes: place.notes,
                          tags: place.tags,
                        },
                        firstOcc
                      );
                      toast(t("cards.share_image_downloaded"), { kind: "success" });
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-base leading-none shrink-0">download</span>
                    <span className="whitespace-nowrap truncate">{t("cards.share_image_png")}</span>
                  </button>
                  {canSharePublicLinks && (
                  <button
                    type="button"
                    onClick={handleCopyPublicLink}
                    className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-base leading-none shrink-0">link</span>
                    <span className="whitespace-nowrap truncate">{t("cards.share_public_link")}</span>
                  </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyPlace}
                    className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                  >
                    <span className="material-symbols-outlined text-base leading-none text-slate-500 shrink-0">content_copy</span>
                    <span className="whitespace-nowrap truncate">{t("cards.copy_place_tooltip")}</span>
                  </button>
                  {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none text-orange-600 shrink-0">ios_share</span>
                      <span className="whitespace-nowrap truncate">{t("cards.share_native")}</span>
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
