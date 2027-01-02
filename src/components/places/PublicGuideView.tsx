"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  importPublicGuidePlaceToSpaceAction,
  importPublicGuideToSpaceAction,
  type PublicGuideData,
} from "@/lib/actions/lists";
import { togglePublicListUpvoteAction } from "@/lib/actions/explore";
import type { PlaceWithDetails } from "@/lib/actions/places";
import { MapContainerWrapper } from "@/components/map/MapContainerWrapper";
import { GastroMapLogo } from "@/components/ui/GastroMapLogo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { OccasionIcon } from "@/components/ui/OccasionIcon";
import { LinkifiedText } from "@/components/ui/LinkifiedText";
import { useToast } from "@/components/ui/Toast";
import { useT } from "@/lib/i18n/client";
import { copyText, shareOrCopy } from "@/lib/clipboard";
import { generatePlacesPdf } from "@/lib/pdf";
import { downloadListStoryPng, type StoryTheme } from "@/lib/share-card-image";
import { downloadGastromapFile } from "@/lib/gastromap-format";
import { InviteQrModal } from "@/components/ui/InviteQrModal";
import { buildGoogleMapsRouteUrl } from "@/lib/route-order";
import { ExportTripCalendarModal } from "@/components/places/ExportTripCalendarModal";

const PRICE_RANGE_LABELS: Record<string, string> = {
  "€": "< 20 €",
  "€€": "20-30 €",
  "€€€": "30-40 €",
  "€€€€": "> 40 €",
  "???": "???",
};

interface GuideTargetSpaceOption {
  id: string | null;
  name: string;
  icon?: string;
  isPersonal?: boolean;
}

interface PublicGuideViewProps {
  guide: PublicGuideData;
  canEdit?: boolean;
  canVote?: boolean;
  availableSpaces?: GuideTargetSpaceOption[];
}

export function PublicGuideView({
  guide,
  canEdit = false,
  canVote = false,
  availableSpaces = [],
}: PublicGuideViewProps) {
  const { t } = useT();
  const { toast } = useToast();
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [showStoryPicker, setShowStoryPicker] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [generatingStory, setGeneratingStory] = useState(false);
  const [saveModalTarget, setSaveModalTarget] = useState<
    | { mode: "guide" }
    | { mode: "place"; placeId: string; placeName: string; city: string | null }
    | null
  >(null);
  const [importedPlaceIds, setImportedPlaceIds] = useState<string[]>([]);
  const [showTripCalendarModal, setShowTripCalendarModal] = useState(false);
  const [savingToSpaceId, setSavingToSpaceId] = useState<string | null>(null);
  const [selectedDayFilter, setSelectedDayFilter] = useState<string | null>(null);
  const [checkedPlaceIds, setCheckedPlaceIds] = useState<string[]>([]);
  const [upvotesCount, setUpvotesCount] = useState(guide.upvotesCount ?? 0);
  const [userHasVoted, setUserHasVoted] = useState(Boolean(guide.userHasVoted));
  const [voting, setVoting] = useState(false);

  const checklistStorageKey = `gastromap_guide_checked_${guide.shareSlug}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(checklistStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setCheckedPlaceIds(parsed.filter((id): id is string => typeof id === "string"));
        }
      }
    } catch {
      // Silencioso si localStorage no está disponible
    }
  }, [checklistStorageKey]);

  function toggleCheckedPlace(placeId: string) {
    setCheckedPlaceIds((prev) => {
      const next = prev.includes(placeId)
        ? prev.filter((id) => id !== placeId)
        : [...prev, placeId];
      try {
        localStorage.setItem(checklistStorageKey, JSON.stringify(next));
      } catch {
        // Silencioso
      }
      return next;
    });
  }

  function resetChecklist() {
    setCheckedPlaceIds([]);
    try {
      localStorage.removeItem(checklistStorageKey);
    } catch {
      // Silencioso
    }
  }
  const hasDayLabels = useMemo(
    () => guide.items.some((item) => Boolean(item.dayLabel?.trim())),
    [guide.items]
  );
  const [viewMode, setViewMode] = useState<"itinerary" | "list">(() =>
    guide.items.some((item) => Boolean(item.dayLabel?.trim())) ? "itinerary" : "list"
  );

  const authorHandle = guide.authorUsername ? `@${guide.authorUsername}` : guide.authorName;

  const visibleItems = useMemo(() => {
    if (!selectedDayFilter) return guide.items;
    if (selectedDayFilter === "__unassigned__") {
      return guide.items.filter((item) => !item.dayLabel?.trim());
    }
    return guide.items.filter((item) => (item.dayLabel?.trim() || "") === selectedDayFilter);
  }, [guide.items, selectedDayFilter]);

  // Adaptamos los ítems públicos visibles al formato esperado por MapView (solo datos públicos)
  const mapPlaces = useMemo<PlaceWithDetails[]>(() => {
    const now = new Date();
    return visibleItems.map((item) => ({
      id: item.placeId,
      groupId: null,
      name: item.name,
      address: item.address,
      city: item.city,
      country: null,
      latitude: item.latitude,
      longitude: item.longitude,
      googleMapsUrl: item.googleMapsUrl,
      priceRange: item.priceRange,
      notes: item.notes,
      communityPublished: true,
      isClosed: false,
      googlePlaceId: null,
      mapsUrlKey: null,
      deletedAt: null,
      createdById: "",
      createdAt: now,
      updatedAt: now,
      createdByName: guide.authorName,
      createdByUsername: guide.authorUsername,
      occasions: item.occasions,
      tags: item.tags,
      isFavorite: false,
      personalStatus: null,
      rating: null,
      privateNotes: null,
      commentsCount: 0,
    }));
  }, [visibleItems, guide.authorName, guide.authorUsername]);

  const mappableItems = useMemo(
    () => visibleItems.filter((item) => item.latitude != null && item.longitude != null),
    [visibleItems]
  );

  // Construye URL de ruta en Google Maps cuando hay al menos 2 paradas con coordenadas
  const googleRouteUrl = useMemo(() => buildGoogleMapsRouteUrl(visibleItems), [visibleItems]);

  const dayGroups = useMemo(() => {
    const groups = new Map<string, Array<{ item: PublicGuideData["items"][number]; globalIdx: number }>>();
    guide.items.forEach((item, globalIdx) => {
      const key = item.dayLabel?.trim() || "";
      const list = groups.get(key) || [];
      list.push({ item, globalIdx });
      groups.set(key, list);
    });
    const ordered: Array<{ dayKey: string; entries: Array<{ item: PublicGuideData["items"][number]; globalIdx: number }> }> = [];
    let unassigned: Array<{ item: PublicGuideData["items"][number]; globalIdx: number }> | null = null;
    for (const [dayKey, entries] of groups.entries()) {
      if (!dayKey) {
        unassigned = entries;
      } else {
        ordered.push({ dayKey, entries });
      }
    }
    if (unassigned) {
      ordered.push({ dayKey: "", entries: unassigned });
    }
    return ordered;
  }, [guide.items]);

  const visibleDayGroups = useMemo(() => {
    if (!selectedDayFilter) return dayGroups;
    if (selectedDayFilter === "__unassigned__") {
      return dayGroups.filter((g) => g.dayKey === "");
    }
    return dayGroups.filter((g) => g.dayKey === selectedDayFilter);
  }, [dayGroups, selectedDayFilter]);

  async function handleCopyLink() {
    if (typeof window === "undefined") return;
    const ok = await copyText(window.location.href);
    if (ok) {
      toast(t("lists.link_copied_toast"), { kind: "success" });
    }
  }

  async function handleShare() {
    if (typeof window === "undefined") return;
    const url = window.location.href;
    const text = `${guide.name} — GastroMap`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: guide.name, text, url });
        return;
      } catch {
        // Cancelado por el usuario
        return;
      }
    }
    await handleCopyLink();
  }

  function handleWhatsApp() {
    if (typeof window === "undefined") return;
    const url = window.location.href;
    const text = `${guide.name} — ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  async function handleImportGuide(targetGroupId: string | null) {
    if (savingToSpaceId !== null) return;
    setSavingToSpaceId(targetGroupId ?? "__personal__");
    const res = await importPublicGuideToSpaceAction(guide.shareSlug, targetGroupId, {
      createListCopy: true,
    });
    setSavingToSpaceId(null);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    setSaveModalTarget(null);
    if (res.createdListName) {
      toast(
        t("explore.import_success_with_list", {
          list: res.createdListName,
          imported: String(res.importedCount || 0),
          skipped: String(res.skippedCount || 0),
        }),
        { kind: "success" }
      );
    } else if ((res.importedCount || 0) === 0) {
      toast(t("lists.save_guide_all_skipped_toast"), { kind: "info" });
    } else {
      toast(
        t("lists.save_guide_imported_toast", {
          imported: String(res.importedCount || 0),
          skipped: String(res.skippedCount || 0),
        }),
        { kind: "success" }
      );
    }
  }

  async function handleImportSinglePlace(placeId: string, targetGroupId: string | null) {
    if (savingToSpaceId !== null) return;
    setSavingToSpaceId(targetGroupId ?? "__personal__");
    const res = await importPublicGuidePlaceToSpaceAction(guide.shareSlug, placeId, targetGroupId);
    setSavingToSpaceId(null);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    const chosenSpace = availableSpaces.find((sp) => sp.id === targetGroupId);
    const spaceLabel = chosenSpace?.name || t("header.personal_map");
    setImportedPlaceIds((prev) => (prev.includes(placeId) ? prev : [...prev, placeId]));
    setSaveModalTarget(null);
    if (res.skippedDuplicate) {
      toast(
        t("lists.add_place_duplicate_toast", {
          place: res.placeName || "",
          space: spaceLabel,
        }),
        { kind: "info" }
      );
    } else {
      toast(
        t("lists.add_place_imported_toast", {
          place: res.placeName || "",
          space: spaceLabel,
        }),
        { kind: "success" }
      );
    }
  }

  async function handleToggleUpvote() {
    if (!canVote || voting) return;
    const prevVoted = userHasVoted;
    const prevCount = upvotesCount;
    setVoting(true);
    setUserHasVoted(!prevVoted);
    setUpvotesCount(Math.max(0, prevCount + (prevVoted ? -1 : 1)));
    const res = await togglePublicListUpvoteAction(guide.id);
    setVoting(false);
    if (res.error) {
      setUserHasVoted(prevVoted);
      setUpvotesCount(prevCount);
      toast(res.error, { kind: "error" });
      return;
    }
    if (typeof res.voted === "boolean" && typeof res.upvotesCount === "number") {
      setUserHasVoted(res.voted);
      setUpvotesCount(res.upvotesCount);
    }
  }

  async function handleDownloadPdf() {
    if (typeof window === "undefined" || visibleItems.length === 0) return;
    const pdfBytes = generatePlacesPdf(
      visibleItems.map((item) => ({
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
      selectedDayFilter
        ? `${guide.name} (${selectedDayFilter === "__unassigned__" ? t("lists.unassigned_day") : selectedDayFilter})`
        : guide.name
    );
    const copy = new Uint8Array(pdfBytes.byteLength);
    copy.set(pdfBytes);
    const blob = new Blob([copy.buffer], { type: "application/pdf" });
    const { downloadBlob } = await import("@/lib/download-file");
    await downloadBlob(blob, `${guide.shareSlug || "guia"}-gastromap.pdf`);
  }

  async function handleDownloadStoryPng(theme: StoryTheme) {
    if (typeof window === "undefined" || visibleItems.length === 0) return;
    setGeneratingStory(true);
    setShowStoryPicker(false);
    try {
      const publicUrl = `${window.location.origin}/guide/${guide.shareSlug}`;
      await downloadListStoryPng({
        title: selectedDayFilter
          ? `${guide.name} (${selectedDayFilter === "__unassigned__" ? t("lists.unassigned_day") : selectedDayFilter})`
          : guide.name,
        subtitle: guide.description || null,
        author: guide.authorUsername ? `@${guide.authorUsername}` : guide.authorName || null,
        stops: visibleItems.map((item) => ({
          name: item.name,
          city: item.city,
          priceRange: item.priceRange,
          note:
            item.note ||
            (item.topDishes && item.topDishes.length > 0
              ? `🍽️ ${item.topDishes.join(", ")}`
              : item.notes) ||
            null,
          tag: item.tags?.[0] || null,
        })),
        qrUrl: publicUrl,
        theme,
        ctaLabel: t("lists.story_cta_qr"),
        moreLabel: (extra) => t("lists.story_more_places", { count: extra }),
      });
      toast(t("lists.story_generated_toast"), { kind: "success" });
    } finally {
      setGeneratingStory(false);
    }
  }

  function handleDownloadGastromap() {
    if (typeof window === "undefined" || visibleItems.length === 0) return;
    downloadGastromapFile({
      title: guide.name,
      description: guide.description || null,
      author: guide.authorUsername ? `@${guide.authorUsername}` : guide.authorName || null,
      updatedAt: guide.updatedAt,
      places: visibleItems.map((item) => ({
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
  }

  function focusPlaceOnMap(placeId: string) {
    setSelectedPlaceId(placeId);
    const mapEl = document.getElementById("public-guide-map");
    if (mapEl && window.innerWidth < 1024) {
      mapEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  return (
    <div className="min-h-screen bg-[#faf9ff] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Cabecera pública */}
      <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top,0px)] bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800">
        <div className="max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center group shrink-0">
            <GastroMapLogo
              iconClassName="w-7 h-7 sm:w-8 sm:h-8 group-hover:scale-105 transition-transform"
              textClassName="text-base sm:text-lg"
            />
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <ThemeToggle />
            <LanguageSelector />
            {canEdit && (
              <Link
                href="/?openLists=1"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60 hover:bg-indigo-100 text-xs font-bold transition shrink-0"
                title={t("lists.edit_list_btn")}
              >
                <span className="material-symbols-outlined text-sm leading-none">edit</span>
                <span className="hidden sm:inline">{t("lists.edit_list_btn")}</span>
              </Link>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition shadow-xs shrink-0"
              title={t("lists.back_to_gastromap")}
            >
              <span className="material-symbols-outlined text-sm leading-none">explore</span>
              <span className="hidden sm:inline">{t("lists.back_to_gastromap")}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] space-y-6">
        {/* Hero de la guía: título a ancho completo + barra limpia de acciones */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0 border border-orange-200/60 dark:border-orange-800/50">
              <span className="material-symbols-outlined text-2xl sm:text-3xl leading-none">
                {guide.icon || "bookmark"}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                  <span className="material-symbols-outlined text-[13px] leading-none">public</span>
                  {t("lists.public_guide_badge")}
                </span>
                {guide.isAuto && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                    <span className="material-symbols-outlined text-[13px] leading-none">bolt</span>
                    {t("lists.auto_badge")}
                  </span>
                )}
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t("lists.public_guide_by", { author: authorHandle })}
                </span>
                <span className="text-xs text-slate-300 dark:text-slate-700">•</span>
                <span className="text-xs font-bold text-orange-600 dark:text-orange-400">
                  {guide.items.length}{" "}
                  {guide.items.length === 1 ? t("places.locale_single") : t("places.locales_count")}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight break-words">
                {guide.name}
              </h1>
              {guide.description && (
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-3xl leading-relaxed">
                  {guide.description}
                </p>
              )}
            </div>
          </div>

          {/* Barra limpia de acciones: principales a la izquierda, Compartir y ⋯ a la derecha */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              {canVote ? (
                <button
                  type="button"
                  disabled={voting}
                  onClick={handleToggleUpvote}
                  aria-pressed={userHasVoted}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-extrabold transition cursor-pointer ${
                    userHasVoted
                      ? "bg-orange-600 text-white border-orange-600 shadow-xs"
                      : "bg-[#f8f9ff] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-orange-400"
                  }`}
                >
                  <span className="material-symbols-outlined text-base leading-none">
                    arrow_drop_up
                  </span>
                  <span>Up · {upvotesCount}</span>
                </button>
              ) : (
                <Link
                  href={`/login?callbackUrl=${encodeURIComponent(`/guide/${guide.shareSlug}`)}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f8f9ff] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-orange-400 text-slate-700 dark:text-slate-200 text-xs font-extrabold transition"
                >
                  <span className="material-symbols-outlined text-base leading-none">
                    arrow_drop_up
                  </span>
                  <span>Up · {upvotesCount}</span>
                </Link>
              )}
              {googleRouteUrl && (
                <a
                  href={googleRouteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition shadow-xs"
                >
                  <span className="material-symbols-outlined text-base leading-none">route</span>
                  <span>{t("lists.open_google_route")}</span>
                </a>
              )}
              {availableSpaces.length > 0 && guide.items.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSaveModalTarget({ mode: "guide" })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/50 text-xs font-bold transition cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base leading-none">library_add</span>
                  <span>{t("lists.save_guide_to_gastromap")}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 relative">
              {/* Menú Compartir */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    setShowShareMenu((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-bold transition cursor-pointer ${
                    showShareMenu
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-orange-400"
                  }`}
                >
                  <span className="material-symbols-outlined text-sm leading-none">share</span>
                  <span>{t("lists.share_toggle_btn")}</span>
                  <span className="material-symbols-outlined text-sm leading-none">
                    {showShareMenu ? "expand_less" : "expand_more"}
                  </span>
                </button>
                {showShareMenu && (
                  <div className="absolute right-0 top-full mt-1.5 z-40 w-56 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-1.5 space-y-0.5 gm-popover-in">
                    <button
                      type="button"
                      onClick={() => {
                        setShowShareMenu(false);
                        void handleShare();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none text-orange-600">
                        content_copy
                      </span>
                      <span>{t("lists.copy_link")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowShareMenu(false);
                        handleWhatsApp();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none">chat</span>
                      <span>WhatsApp</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setShowShareMenu(false);
                        const result = await shareOrCopy({
                          title: guide.name,
                          text: guide.name,
                          url: window.location.href,
                        });
                        if (result === "copied") {
                          toast(t("common.share_copied"), { kind: "success" });
                        }
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none text-orange-600">
                        share
                      </span>
                      <span>{t("common.share")}</span>
                    </button>
                    {visibleItems.length > 0 && (
                      <>
                        <button
                          type="button"
                          disabled={generatingStory}
                          onClick={() => setShowStoryPicker((prev) => !prev)}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-orange-700 dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950/40 transition cursor-pointer text-left disabled:opacity-40"
                        >
                          <span className="inline-flex items-center gap-2">
                            <span className="material-symbols-outlined text-base leading-none">
                              smartphone
                            </span>
                            <span>{t("lists.story_btn")}</span>
                          </span>
                          <span className="material-symbols-outlined text-sm leading-none">
                            {showStoryPicker ? "expand_less" : "expand_more"}
                          </span>
                        </button>
                        {showStoryPicker && (
                          <div className="flex flex-wrap gap-1 px-2 py-1">
                            {(
                              [
                                { id: "warm", label: t("lists.story_theme_warm"), cls: "bg-gradient-to-r from-orange-600 to-amber-700 text-white" },
                                { id: "dark", label: t("lists.story_theme_dark"), cls: "bg-slate-900 text-white" },
                                { id: "light", label: t("lists.story_theme_light"), cls: "bg-white text-slate-800 border border-slate-300" },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setShowShareMenu(false);
                                  setShowStoryPicker(false);
                                  void handleDownloadStoryPng(opt.id);
                                }}
                                className={`px-2 py-1 rounded-full text-[10.5px] font-bold shadow-xs hover:opacity-90 transition cursor-pointer ${opt.cls}`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowShareMenu(false);
                        setShowQr(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                    >
                      <span className="material-symbols-outlined text-base leading-none text-slate-500">
                        qr_code_2
                      </span>
                      <span>QR</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Menú ⋯ (archivos / exportación) */}
              {guide.items.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setShowShareMenu(false);
                      setShowMoreMenu((prev) => !prev);
                    }}
                    aria-label={t("lists.more_actions_aria")}
                    title={t("lists.more_actions_aria")}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400 transition cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg leading-none">
                      more_horiz
                    </span>
                  </button>
                  {showMoreMenu && (
                    <div className="absolute right-0 top-full mt-1.5 z-40 w-52 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-1.5 space-y-0.5 gm-popover-in">
                      <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        {t("lists.export_toggle_btn")}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          void handleDownloadPdf();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                      >
                        <span className="material-symbols-outlined text-base leading-none text-rose-500">
                          picture_as_pdf
                        </span>
                        <span>{t("lists.download_pdf_btn")}</span>
                      </button>
                      {visibleItems.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setShowMoreMenu(false);
                              setShowTripCalendarModal(true);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                          >
                            <span className="material-symbols-outlined text-base leading-none text-indigo-500">
                              date_range
                            </span>
                            <span>{t("lists.export_trip_ics_btn")}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowMoreMenu(false);
                              handleDownloadGastromap();
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#f2f3ff] dark:hover:bg-slate-800 transition cursor-pointer text-left"
                          >
                            <span className="material-symbols-outlined text-base leading-none text-slate-500">
                              data_object
                            </span>
                            <span>{t("lists.export_gastromap_btn")}</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Contenido: Lista numerada + Mapa interactivo */}
        {guide.items.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center">
            <span className="material-symbols-outlined text-4xl text-slate-300 dark:text-slate-600 mb-2">
              bookmark_border
            </span>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              {t("lists.no_places_in_list")}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Mapa: arriba en móvil, sticky a la derecha en escritorio */}
            {mappableItems.length > 0 && (
              <div
                id="public-guide-map"
                className="lg:col-span-6 lg:order-2 lg:sticky lg:top-20 rounded-3xl overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 h-[300px] sm:h-[380px] lg:h-[calc(100vh-7rem)]"
              >
                <MapContainerWrapper
                  places={mapPlaces}
                  selectedPlaceId={selectedPlaceId}
                  onSelectPlace={(id) => setSelectedPlaceId(id)}
                  occasionMap={guide.occasionMap}
                  routePoints={mappableItems.map(
                    (it) => [it.latitude, it.longitude] as [number, number]
                  )}
                  isFiltered={true}
                />
              </div>
            )}

            {/* Tarjetas numeradas de paradas */}
            <div className={`${mappableItems.length > 0 ? "lg:col-span-6 lg:order-1" : "lg:col-span-12"} space-y-4`}>
              {guide.items.length > 0 && (() => {
                const doneCount = guide.items.filter((it) =>
                  checkedPlaceIds.includes(it.placeId)
                ).length;
                if (doneCount === 0) return null;
                return (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs shadow-2xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-base text-emerald-600 leading-none">
                        task_alt
                      </span>
                      <span>
                        {t("lists.checklist_progress", {
                          done: String(doneCount),
                          total: String(guide.items.length),
                        })}
                      </span>
                    </span>
                    {doneCount > 0 && (
                      <button
                        type="button"
                        onClick={resetChecklist}
                        className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        {t("lists.checklist_reset")}
                      </button>
                    )}
                  </div>
                );
              })()}

              {hasDayLabels && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs self-start">
                    <button
                      type="button"
                      onClick={() => setViewMode("itinerary")}
                      className={`px-3 py-1 rounded-full text-xs font-extrabold transition cursor-pointer ${
                        viewMode === "itinerary"
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:text-indigo-600"
                      }`}
                    >
                      🗓️ {t("lists.itinerary_mode")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("list")}
                      className={`px-3 py-1 rounded-full text-xs font-extrabold transition cursor-pointer ${
                        viewMode === "list"
                          ? "bg-orange-600 text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:text-orange-600"
                      }`}
                    >
                      📋 {t("lists.list_mode")}
                    </button>
                  </div>

                  {/* Píldoras de filtro por día (actualizan mapa, tarjetas y PDF) */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setSelectedDayFilter(null)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer border ${
                        selectedDayFilter === null
                          ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:border-indigo-300"
                      }`}
                    >
                      {t("lists.all_days")} ({guide.items.length})
                    </button>
                    {dayGroups.map((grp) => {
                      const filterVal = grp.dayKey || "__unassigned__";
                      const active = selectedDayFilter === filterVal;
                      return (
                        <button
                          key={filterVal}
                          type="button"
                          onClick={() =>
                            setSelectedDayFilter((prev) =>
                              prev === filterVal ? null : filterVal
                            )
                          }
                          className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition cursor-pointer border ${
                            active
                              ? "bg-indigo-600 border-indigo-600 text-white shadow-xs"
                              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:border-indigo-300"
                          }`}
                        >
                          {grp.dayKey || t("lists.unassigned_day")} ({grp.entries.length})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {(() => {
                const renderStopCard = (
                  item: PublicGuideData["items"][number],
                  stopNumber: number
                ) => {
                  const isSelected = selectedPlaceId === item.placeId;
                  const isChecked = checkedPlaceIds.includes(item.placeId);
                  const hasCoords = item.latitude != null && item.longitude != null;
                  const mapsHref =
                    item.googleMapsUrl ||
                    (hasCoords
                      ? `https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}`
                      : null);

                  return (
                    <article
                      key={item.itemId}
                      className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border transition shadow-xs ${
                        isSelected
                          ? "border-orange-500 ring-2 ring-orange-500/30 shadow-md"
                          : isChecked
                            ? "border-emerald-200/80 dark:border-emerald-900/50 opacity-80"
                            : "border-slate-200/80 dark:border-slate-800 hover:border-orange-300 dark:hover:border-orange-800/60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                          <button
                            type="button"
                            onClick={() => toggleCheckedPlace(item.placeId)}
                            title={t("lists.checklist_progress", {
                              done: String(checkedPlaceIds.length),
                              total: String(guide.items.length),
                            })}
                            className={`w-7 h-7 rounded-full font-extrabold text-xs flex items-center justify-center shrink-0 shadow-xs transition cursor-pointer ${
                              isChecked
                                ? "bg-emerald-600 text-white"
                                : "bg-orange-600 text-white hover:bg-orange-700"
                            }`}
                          >
                            {isChecked ? "✓" : stopNumber}
                          </button>
                          <h2
                            className={`font-bold text-base leading-snug break-words ${
                              isChecked
                                ? "line-through text-slate-400 dark:text-slate-500"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {item.name}
                          </h2>
                          {viewMode === "list" && item.dayLabel && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                              🗓️ {item.dayLabel}
                            </span>
                          )}
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[#6ffbbe] text-[#005236] font-bold text-[11px] shrink-0">
                          {PRICE_RANGE_LABELS[item.priceRange] || item.priceRange}
                        </span>
                      </div>

                      {(item.city || item.address) && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex items-center gap-1 min-w-0">
                          <span className="material-symbols-outlined text-sm text-orange-600 leading-none shrink-0">
                            location_on
                          </span>
                          <span className="truncate">
                            {item.city ? item.city : ""}
                            {item.city && item.address ? " • " : ""}
                            {item.address || ""}
                          </span>
                        </p>
                      )}

                      {item.note && (
                        <div className="mt-2.5 text-xs text-indigo-900 dark:text-indigo-200 font-medium bg-indigo-50/80 dark:bg-indigo-950/40 border-l-2 border-indigo-500 px-3 py-2 rounded-r-xl leading-relaxed">
                          📝 <LinkifiedText text={item.note} />
                        </div>
                      )}

                      {(item.occasions.length > 0 || (item.topDishes && item.topDishes.length > 0) || item.tags.length > 0) && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                          {item.occasions.map((occId) => {
                            const occ = guide.occasionMap[occId];
                            if (!occ) return null;
                            return (
                              <span
                                key={occId}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                              >
                                <OccasionIcon icon={occ.icon} className="text-xs" />
                                <span>{occ.name}</span>
                              </span>
                            );
                          })}
                          {item.topDishes?.map((dish) => (
                            <span
                              key={`dish-${dish}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-900/50 text-[11px] font-semibold"
                            >
                              <span>🍽️</span>
                              <span>{dish}</span>
                            </span>
                          ))}
                          {item.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded-md bg-slate-100/80 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 text-[11px] font-medium"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {item.notes && (
                        <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 italic bg-slate-50 dark:bg-slate-800/50 border-l-2 border-orange-400 px-3 py-2 rounded-r-xl leading-relaxed">
                          «<LinkifiedText text={item.notes} />»
                        </p>
                      )}

                      <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
                        {availableSpaces.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setSaveModalTarget({
                                mode: "place",
                                placeId: item.placeId,
                                placeName: item.name,
                                city: item.city,
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                              importedPlaceIds.includes(item.placeId)
                                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60 hover:bg-emerald-100"
                                : "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-800/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60"
                            }`}
                          >
                            <span className="material-symbols-outlined text-sm leading-none">
                              {importedPlaceIds.includes(item.placeId)
                                ? "check_circle"
                                : "add_location_alt"}
                            </span>
                            <span>
                              {importedPlaceIds.includes(item.placeId)
                                ? t("lists.add_place_added_again")
                                : t("lists.add_place_to_my_map")}
                            </span>
                          </button>
                        )}
                        {hasCoords && (
                          <button
                            type="button"
                            onClick={() => focusPlaceOnMap(item.placeId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-900/50 transition cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-sm leading-none">explore</span>
                            <span>{t("cards.view_on_map")}</span>
                          </button>
                        )}
                        {mapsHref && (
                          <a
                            href={mapsHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                          >
                            <span className="material-symbols-outlined text-sm leading-none">open_in_new</span>
                            <span>Google Maps</span>
                          </a>
                        )}
                      </div>
                    </article>
                  );
                };

                if (hasDayLabels && viewMode === "itinerary") {
                  return (
                    <div className="space-y-6">
                      {visibleDayGroups.map(({ dayKey, entries }) => {
                        const dayRouteUrl = buildGoogleMapsRouteUrl(entries.map((e) => e.item));
                        return (
                          <section key={dayKey || "__unassigned__"} className="space-y-3">
                            <div className="flex items-center justify-between gap-2 px-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="px-3 py-1 rounded-full bg-indigo-600 text-white text-xs font-extrabold shadow-xs truncate">
                                  🗓️ {dayKey || t("lists.unassigned_day")}
                                </span>
                                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                                  {entries.length}{" "}
                                  {entries.length === 1 ? t("places.locale_single") : t("places.locales_count")}
                                </span>
                              </div>
                              {dayRouteUrl && (
                                <a
                                  href={dayRouteUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition shrink-0"
                                >
                                  <span className="material-symbols-outlined text-sm leading-none">
                                    alt_route
                                  </span>
                                  <span>{t("lists.day_route_btn")}</span>
                                </a>
                              )}
                            </div>
                            <div className="space-y-3 pl-2 sm:pl-3 border-l-2 border-indigo-200 dark:border-indigo-900/60">
                              {entries.map((entry, dayIdx) =>
                                renderStopCard(entry.item, dayIdx + 1)
                              )}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {visibleItems.map((item, idx) => renderStopCard(item, idx + 1))}
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </main>
      {showQr && typeof window !== "undefined" && (
        <InviteQrModal
          isOpen={showQr}
          onClose={() => setShowQr(false)}
          url={window.location.href}
          title={guide.name}
        />
      )}
      {saveModalTarget && (
        <div
          className="fixed inset-0 z-[1200] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm text-left"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSaveModalTarget(null);
          }}
        >
          <div className="w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100">
                  {saveModalTarget.mode === "place"
                    ? t("lists.add_place_modal_title", { place: saveModalTarget.placeName })
                    : t("lists.save_guide_modal_title")}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {saveModalTarget.mode === "place"
                    ? t("lists.add_place_modal_subtitle")
                    : t("lists.save_guide_modal_subtitle", { count: guide.items.length })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSaveModalTarget(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer shrink-0"
                aria-label={t("common.close")}
              >
                <span className="material-symbols-outlined text-base leading-none">close</span>
              </button>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {availableSpaces.map((sp) => {
                const key = sp.id ?? "__personal__";
                const busy = savingToSpaceId === key;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={savingToSpaceId !== null}
                    onClick={() => {
                      if (saveModalTarget.mode === "place") {
                        handleImportSinglePlace(saveModalTarget.placeId, sp.id);
                      } else {
                        handleImportGuide(sp.id);
                      }
                    }}
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#f8f9ff] dark:bg-slate-800/50 hover:border-indigo-400 text-left transition cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-lg shrink-0">{sp.icon || "🍻"}</span>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {sp.name}
                        </span>
                        <span className="inline-block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          {sp.isPersonal || sp.id === null
                            ? t("lists.target_space_personal_hint")
                            : t("lists.target_space_group_hint")}
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                      {busy
                        ? t("common.loading")
                        : saveModalTarget.mode === "place"
                          ? t("lists.add_place_confirm")
                          : t("lists.save_guide_confirm")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showTripCalendarModal && (
        <ExportTripCalendarModal
          isOpen={showTripCalendarModal}
          onClose={() => setShowTripCalendarModal(false)}
          tripName={guide.name}
          items={visibleItems}
        />
      )}
    </div>
  );
}
