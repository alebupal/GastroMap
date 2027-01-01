"use client";

import { useState, useMemo, useEffect, useRef, useCallback, useDeferredValue } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlaceCard } from "./PlaceCard";
import type { CopyTargetSpaceOption } from "./CopyPlaceModal";
import { MapContainerWrapper } from "@/components/map/MapContainerWrapper";
import { HorizontalScroll } from "@/components/ui/HorizontalScroll";
import { useT } from "@/lib/i18n/client";
import { useAppMode } from "@/lib/app-mode";
import { buildNativeMapUrl } from "@/lib/app-capabilities";
import { safeExternalHref } from "@/lib/safe-url";
import { normalizeSearchText } from "@/lib/search";
import { buildTasteProfile, scorePlaceByTaste, getTasteSummary } from "@/lib/taste";
import type { PlaceWithDetails, CommunityUserSummary } from "@/lib/actions/places";
import {
  createSavedFilterAction,
  deleteSavedFilterAction,
  type SavedFilterItem,
} from "@/lib/actions/saved-filters";
import {
  buildSavedFilterCriteria,
  normalizeSavedFilterCriteria,
} from "@/lib/saved-filter-criteria";
import { buildSearchIndexMap, filterAndSortPlaces } from "@/lib/explorer-filters";
import { countGroupGems, getTimeBasedOccasionIds } from "@/lib/smart-presets";
import { getPostVisitReminderIds, pickPostVisitReminderPlace } from "@/lib/post-visit";
import { ExplorerBanners } from "./explorer/ExplorerBanners";
import { ExplorerMobileMapCard } from "./explorer/ExplorerMobileMapCard";
import { ExplorerPagination } from "./explorer/ExplorerPagination";
import { ExplorerCompareBar } from "./explorer/ExplorerCompareBar";
import { ExplorerMoreMenu } from "./explorer/ExplorerMoreMenu";
import { WhereToGoMenu } from "./explorer/WhereToGoMenu";
import {
  getAiStatusAction,
  parseNaturalFilterWithAiAction,
  type NaturalFilterAiResult,
} from "@/lib/actions/ai";
import { ExplorerRadiusBar } from "./explorer/ExplorerRadiusBar";
import { ExplorerSavedFiltersBar } from "./explorer/ExplorerSavedFiltersBar";
import { ExplorerForYouBanner } from "./explorer/ExplorerForYouBanner";
import { ExplorerCustomPointBar } from "./explorer/ExplorerCustomPointBar";
import { ExplorerModals } from "./explorer/ExplorerModals";
import { parseCityCountry, findCountry, resolveFilterCity } from "@/lib/location";
import { MultiSearchableSelect } from "@/components/ui/MultiSearchableSelect";
import { CustomSelect, type CustomSelectOption } from "@/components/ui/CustomSelect";
import { ScrollToTop } from "@/components/ui/ScrollToTop";
import { OfflineSyncBanner } from "@/components/pwa/OfflineSyncBanner";
import { OccasionIcon } from "@/components/ui/OccasionIcon";
import { MobileBottomNav, MOBILE_NAV_EVENTS } from "@/components/layout/MobileBottomNav";
import { MobileFilterBar } from "./MobileFilterBar";
import { useToast } from "@/components/ui/Toast";
import { HelpTip } from "@/components/ui/HelpTip";
import { copyText } from "@/lib/clipboard";
import { getGroupPulseBadgeAction } from "@/lib/actions/activity";
import { getQuickNotesAction, type QuickPlaceNoteItem } from "@/lib/actions/quick-notes";
import { parseQuickNoteForForm } from "@/lib/quick-notes-utils";
import { APP_VERSION } from "@/lib/version";
import { LATEST_RELEASE_HIGHLIGHT } from "@/lib/whats-new";

const AiNaturalFilterModal = dynamic(
  () => import("./AiNaturalFilterModal").then((m) => ({ default: m.AiNaturalFilterModal })),
  { ssr: false }
);

const DecisionAssistantModal = dynamic(() =>
  import("./DecisionAssistantModal").then((m) => m.DecisionAssistantModal)
);

interface PlacesExplorerProps {
  initialPlaces: PlaceWithDetails[];
  occasionsList: Array<{ id: string; name: string; icon: string; placesCount?: number }>;
  tagsList: { id: string; name: string; placesCount: number; synonyms?: string[] }[];
  currentUserId: string;
  isAdmin: boolean;
  occasionMap: Record<string, { name: string; icon: string }>;
  initialSavedFilters?: SavedFilterItem[];
  communityUsers?: CommunityUserSummary[];
  workspaceMode?: "group" | "personal" | "all";
  activeSpaceName?: string | null;
  isSpaceAdmin?: boolean;
  availableSpaces?: CopyTargetSpaceOption[];
  onSeedDemoPlaces?: () => void;
}

export function PlacesExplorer({
  initialPlaces,
  occasionsList,
  tagsList,
  currentUserId,
  isAdmin,
  occasionMap,
  initialSavedFilters = [],
  communityUsers = [],
  workspaceMode = "group",
  activeSpaceName = null,
  isSpaceAdmin = false,
  availableSpaces = [],
  onSeedDemoPlaces,
}: PlacesExplorerProps) {
  const { t, locale } = useT();
  const { isLocal, canUsePolls } = useAppMode();
  const [showWhatsNewBanner, setShowWhatsNewBanner] = useState(false);
  const { toast } = useToast();
  // Catálogo local sincronizado para reflejar micro-interacciones en 0 ms sin revalidatePath("/")
  const [placesData, setPlacesData] = useState<PlaceWithDetails[]>(initialPlaces);
  useEffect(() => {
    setPlacesData(initialPlaces);
  }, [initialPlaces]);

  // En móvil: alternar entre vista lista o mapa. En desktop: ambas se muestran simultáneamente.
  const [activeMobileView, setActiveMobileView] = useState<"list" | "map">("map");
  // Filtros acumulables
  const [selectedOccasions, setSelectedOccasions] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedDishes, setSelectedDishes] = useState<string[]>([]);
  const [selectedPrices, setSelectedPrices] = useState<string[]>([]);
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [selectedCities, setSelectedCities] = useState<string[]>([]);
  const [showClosedPlaces, setShowClosedPlaces] = useState<boolean>(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [focusedMapTarget, setFocusedMapTarget] = useState<{
    key: string;
    nonce: number;
  } | null>(null);
  const focusNonceRef = useRef(0);
  const [hoveredPlaceId, setHoveredPlaceId] = useState<string | null>(null);
  const handleHoverPlaceId = useCallback((placeId: string | null) => {
    setHoveredPlaceId(placeId);
  }, []);
  const [textSearch, setTextSearch] = useState<string>("");
  const deferredTextSearch = useDeferredValue(textSearch);
  const [mapBoundsFilter, setMapBoundsFilter] = useState<{
    north: number;
    south: number;
    east: number;
    west: number;
  } | null>(null);
  const [customMapPoint, setCustomMapPoint] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [activeListFilter, setActiveListFilter] = useState<{
    id: string;
    name: string;
    icon: string;
    placeIds: string[];
  } | null>(null);
  const [showOnboardingBanner, setShowOnboardingBanner] = useState(false);
  const [showMoreMenuTip, setShowMoreMenuTip] = useState(false);
  const [dismissedPostVisitIds, setDismissedPostVisitIds] = useState<Set<string>>(() => new Set());
  const [recentVisitedPlaceId, setRecentVisitedPlaceId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (localStorage.getItem("gastromap_onboarding_dismissed") !== "1") {
        setShowOnboardingBanner(true);
      }
      if (localStorage.getItem("gastromap_tip_more_dismissed") !== "1") {
        setShowMoreMenuTip(true);
      }
      if (
        LATEST_RELEASE_HIGHLIGHT.version === APP_VERSION &&
        localStorage.getItem("gastromap_whats_new_seen_version") !== APP_VERSION
      ) {
        setShowWhatsNewBanner(true);
      }
      const rawDismissed = localStorage.getItem("gastromap_post_visit_dismissed_v1");
      if (rawDismissed) {
        const parsed = JSON.parse(rawDismissed);
        if (Array.isArray(parsed)) {
          setDismissedPostVisitIds(new Set(parsed.filter((id): id is string => typeof id === "string")));
        }
      }
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }, []);

  function handleDismissPostVisit(placeId: string) {
    setDismissedPostVisitIds((prev) => {
      const next = new Set(prev);
      next.add(placeId);
      try {
        const cleanIds: string[] = [];
        for (const rawId of next) {
          if (typeof rawId === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(rawId)) {
            cleanIds.push(rawId);
          }
        }
        window.localStorage.setItem(
          "gastromap_post_visit_dismissed_v1",
          JSON.stringify(cleanIds.slice(-500))
        );
      } catch {
        // Silencioso
      }
      return next;
    });
  }

  function handleDismissAllPostVisit() {
    setDismissedPostVisitIds((prev) => {
      const next = new Set(prev);
      for (const id of getPostVisitReminderIds(placesData, prev)) {
        next.add(id);
      }
      try {
        const cleanIds: string[] = [];
        for (const rawId of next) {
          if (typeof rawId === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(rawId)) {
            cleanIds.push(rawId);
          }
        }
        window.localStorage.setItem(
          "gastromap_post_visit_dismissed_v1",
          JSON.stringify(cleanIds.slice(-1000))
        );
      } catch {
        // Silencioso
      }
      return next;
    });
  }

  function handleDismissOnboarding() {
    setShowOnboardingBanner(false);
    try {
      localStorage.setItem("gastromap_onboarding_dismissed", "1");
    } catch {
      // Silencioso
    }
  }

  const handlePersonalUpdate = useCallback(
    (
      placeId: string,
      patch: Partial<
        Pick<
          PlaceWithDetails,
          "isFavorite" | "personalStatus" | "rating" | "privateNotes" | "isClosed"
        >
      >
    ) => {
      if (patch.personalStatus === "visited") {
        setRecentVisitedPlaceId(placeId);
      }
      setPlacesData((prev) =>
        prev.map((p) => {
          if (p.id !== placeId) return p;
          const nextFavorite = patch.isFavorite !== undefined ? patch.isFavorite : p.isFavorite;
          const nextStatus =
            patch.personalStatus !== undefined ? patch.personalStatus : p.personalStatus;
          const nextRating = patch.rating !== undefined ? patch.rating : p.rating;
          const nextPrivateNotes =
            patch.privateNotes !== undefined ? patch.privateNotes : p.privateNotes;
          const nextClosed = patch.isClosed !== undefined ? patch.isClosed : p.isClosed;

          const toggleUid = (arr: string[] | undefined, active: boolean) => {
            const base = arr || [];
            if (active) return base.includes(currentUserId) ? base : [...base, currentUserId];
            return base.filter((id) => id !== currentUserId);
          };

          const isVisitedByMe =
            nextStatus === "visited" || (nextRating !== null && (nextRating ?? 0) > 0);
          const nextVisitedIds = toggleUid(p.visitedUserIds, isVisitedByMe);
          const nextPendingIds = toggleUid(p.pendingUserIds, nextStatus === "pending");
          const nextFavoriteIds = toggleUid(p.favoriteUserIds, Boolean(nextFavorite));
          const nextHighRatedIds = toggleUid(
            p.highRatedUserIds,
            nextRating !== null && (nextRating ?? 0) >= 8
          );
          const nextExperienceStatus: PlaceWithDetails["experienceStatus"] = isVisitedByMe
            ? "visited_by_me"
            : nextVisitedIds.some((id) => id !== currentUserId)
              ? "visited_by_others"
              : "untried";

          return {
            ...p,
            isFavorite: nextFavorite,
            personalStatus: nextStatus,
            rating: nextRating,
            privateNotes: nextPrivateNotes,
            isClosed: nextClosed,
            visitedUserIds: nextVisitedIds,
            pendingUserIds: nextPendingIds,
            favoriteUserIds: nextFavoriteIds,
            highRatedUserIds: nextHighRatedIds,
            experienceStatus: nextExperienceStatus,
          };
        })
      );
    },
    [currentUserId]
  );

  // Filtro por espacio (solo aplicable en vista combinada «Todos mis sitios»)
  const [mounted, setMounted] = useState(false);
  const [selectedSpaceFilterIds, setSelectedSpaceFilterIds] = useState<string[]>([]);
  const [isSpaceFilterOpen, setIsSpaceFilterOpen] = useState(false);
  const groupBtnRef = useRef<HTMLButtonElement>(null);
  const groupMenuRef = useRef<HTMLDivElement>(null);
  const [groupCoords, setGroupCoords] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Posicionar menú emergente de espacios con coordenadas fijas (evita cortes de overflow-x)
  const updateGroupCoords = () => {
    if (groupBtnRef.current) {
      const rect = groupBtnRef.current.getBoundingClientRect();
      const popupWidth = window.innerWidth < 640 ? 256 : 288;
      let left = rect.left;
      if (left + popupWidth > window.innerWidth - 12) {
        left = window.innerWidth - popupWidth - 12;
      }
      if (left < 12) left = 12;

      const estimatedHeight = 260;
      let top = rect.bottom + 6;
      if (top + estimatedHeight > window.innerHeight - 12 && rect.top > estimatedHeight + 12) {
        top = rect.top - estimatedHeight - 6;
      }

      setGroupCoords({
        top,
        left,
      });
    }
  };

  useEffect(() => {
    if (!isSpaceFilterOpen) return;

    updateGroupCoords();
    window.addEventListener("scroll", updateGroupCoords, true);
    window.addEventListener("resize", updateGroupCoords);
    return () => {
      window.removeEventListener("scroll", updateGroupCoords, true);
      window.removeEventListener("resize", updateGroupCoords);
    };
  }, [isSpaceFilterOpen]);

  // Cerrar popover de espacios al hacer clic fuera o pulsar Escape
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        groupBtnRef.current &&
        !groupBtnRef.current.contains(target) &&
        groupMenuRef.current &&
        !groupMenuRef.current.contains(target)
      ) {
        setIsSpaceFilterOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsSpaceFilterOpen(false);
      }
    }
    if (isSpaceFilterOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSpaceFilterOpen]);

  // Paginación en modo lista
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Asistente y filtros avanzados (Fase 4)
  const [isRandomModalOpen, setIsRandomModalOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isExportImportOpen, setIsExportImportOpen] = useState(false);
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [showWhereToGo, setShowWhereToGo] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [isAiFilterOpen, setIsAiFilterOpen] = useState(false);
  const [aiSearchMode, setAiSearchMode] = useState(false);
  const [aiSearchQuery, setAiSearchQuery] = useState("");
  const [aiSearchLoading, setAiSearchLoading] = useState(false);

  useEffect(() => {
    let active = true;
    getAiStatusAction()
      .then((status) => {
        if (active) setAiEnabled(status.enabled);
      })
      .catch(() => {
        if (active) setAiEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleApplyAiNaturalFilter = (res: NaturalFilterAiResult) => {
    const priceSymbols: Record<number, string> = {
      1: "€",
      2: "€€",
      3: "€€€",
      4: "€€€€",
    };
    const mappedPrices = res.priceLevels
      .map((lvl) => priceSymbols[lvl])
      .filter((v): v is string => Boolean(v));

    const effectiveQuery = res.query || res.neighborhood || "";
    setTextSearch(effectiveQuery);
    if (res.city) {
      const normalizedCity = resolveFilterCity(res.city) || res.city;
      setSelectedCities([normalizedCity]);
    }
    if (res.nearMe) {
      if (userLocation) {
        if (!radiusKm) setRadiusKm(5);
        setSortBy("distance");
      } else {
        handleRequestLocation();
      }
    }
    if (mappedPrices.length > 0) {
      setSelectedPrices(mappedPrices);
    }
    if (res.tags.length > 0) {
      setSelectedTags(res.tags);
    }
    if (res.minRating !== null) {
      setMinRating(res.minRating);
    }
    if (res.experience !== "all") {
      setExperienceFilter(res.experience);
    }
    setCurrentPage(1);
  };

  const handleRunAiSearch = async () => {
    const clean = aiSearchQuery.trim();
    if (!clean || aiSearchLoading || !aiEnabled) return;
    setAiSearchLoading(true);
    try {
      const availableTags = Array.from(
        new Set(initialPlaces.flatMap((p) => p.tags))
      );
      const res = await parseNaturalFilterWithAiAction({
        prompt: clean,
        availableCities,
        availableTags,
      });
      if (res.error || !res.filter) {
        toast(res.error || t("ai.natural_filter_error"), { kind: "error" });
        return;
      }
      handleApplyAiNaturalFilter(res.filter);
      setAiSearchQuery("");
    } catch {
      toast(t("ai.natural_filter_error"), { kind: "error" });
    } finally {
      setAiSearchLoading(false);
    }
  };
  const [showDesktopFiltersRow, setShowDesktopFiltersRow] = useState(false);
  const [isBulkAddListOpen, setIsBulkAddListOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isPollsOpen, setIsPollsOpen] = useState(false);
  const [initialPollId, setInitialPollId] = useState<string | null>(null);
  const [pollPreselectedIds, setPollPreselectedIds] = useState<string[]>([]);
  const [openPollsCount, setOpenPollsCount] = useState<number>(0);
  const [quickNotes, setQuickNotes] = useState<QuickPlaceNoteItem[]>([]);
  const [isQuickNotesOpen, setIsQuickNotesOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const loadQuickNotes = () => {
      getQuickNotesAction()
        .then((res) => {
          if (active && Array.isArray(res.notes)) {
            setQuickNotes(res.notes);
          }
        })
        .catch(() => {
          // Silencioso
        });
    };
    loadQuickNotes();
    window.addEventListener("gastromap:local-updated", loadQuickNotes);
    return () => {
      active = false;
      window.removeEventListener("gastromap:local-updated", loadQuickNotes);
    };
  }, [workspaceMode, activeSpaceName]);

  useEffect(() => {
    if (workspaceMode === "personal") {
      setOpenPollsCount(0);
      return;
    }
    let active = true;
    getGroupPulseBadgeAction()
      .then((res) => {
        if (active) setOpenPollsCount(res.openPollsCount);
      })
      .catch(() => {
        // Silencioso
      });
    return () => {
      active = false;
    };
  }, [workspaceMode, activeSpaceName]);
  const [experienceFilter, setExperienceFilter] = useState<
    "all" | "visited_by_me" | "untried" | "favorite" | "pending"
  >("all");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyPending, setOnlyPending] = useState(false);

  const experienceCounts = useMemo(() => {
    let favorites = 0;
    let pending = 0;
    let visited = 0;
    let untried = 0;
    for (const p of placesData) {
      if (p.isFavorite) favorites++;
      if (p.personalStatus === "pending") pending++;
      const isVisitedOrRated = p.personalStatus === "visited" || (p.rating !== null && (p.rating ?? 0) > 0);
      if (isVisitedOrRated) visited++;
      else untried++;
    }
    return { total: placesData.length, favorites, pending, visited, untried };
  }, [placesData]);

  const [minRating, setMinRating] = useState<number | null>(null);
  const [minComments, setMinComments] = useState<number | null>(null);
  // Filtro «Plan con amigos» (usuarios con los que vas + modo de coincidencia)
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [friendsFilterMode, setFriendsFilterMode] = useState<
    | "untried_or_pending"
    | "pending_all"
    | "pending_any"
    | "pending_any_even_visited"
    | "favorites_any"
    | "favorites_all"
    | "favorite_for_new"
    | "rated_high_any"
    | "discover_for_some"
    | "visited_all"
    | "added_by_group"
  >("untried_or_pending");
  const [includeMeWithFriends, setIncludeMeWithFriends] = useState(true);
  const [onlyAddedByMe, setOnlyAddedByMe] = useState(false);
  const [onlyGroupUntried, setOnlyGroupUntried] = useState(false);
  const [onlyGroupGems, setOnlyGroupGems] = useState(false);
  const [onlyWithDishes, setOnlyWithDishes] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"list" | "grid">("list");
  const [compactView, setCompactView] = useState<boolean>(false);
  const [hideDesktopMap, setHideDesktopMap] = useState<boolean>(false);

  useEffect(() => {
    try {
      const savedLayout = localStorage.getItem("gastromap_layout_mode");
      const savedCompact = localStorage.getItem("gastromap_compact_view");
      if (savedLayout === "list" || savedLayout === "grid") {
        setLayoutMode(savedLayout);
      }
      if (savedCompact === "true" || savedCompact === "false") {
        setCompactView(savedCompact === "true");
      } else if (!savedLayout) {
        const legacyMode = localStorage.getItem("gastromap_view_mode");
        if (legacyMode === "grid") {
          setLayoutMode("grid");
        } else if (legacyMode === "compact") {
          setLayoutMode("list");
          setCompactView(true);
        }
      }

      if (localStorage.getItem("gastromap_hide_map") === "true") {
        setHideDesktopMap(true);
      }

      const savedPageSize = localStorage.getItem("gastromap_page_size");
      if (savedPageSize) {
        const parsed = Number.parseInt(savedPageSize, 10);
        if ([5, 10, 20, 50, 10000].includes(parsed)) {
          setPageSize(parsed);
        }
      }
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, []);

  function handleToggleDesktopMap() {
    setHideDesktopMap((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("gastromap_hide_map", String(next));
      } catch {
        // Ignorar errores de almacenamiento
      }
      return next;
    });
  }

  function handleChangeLayoutMode(mode: "list" | "grid") {
    setLayoutMode(mode);
    try {
      localStorage.setItem("gastromap_layout_mode", mode);
    } catch {
      // Ignorar errores de almacenamiento
    }
  }

  function handleToggleCompactView() {
    setCompactView((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("gastromap_compact_view", String(next));
      } catch {
        // Ignorar errores de almacenamiento
      }
      return next;
    });
  }

  function handleChangePageSize(nextSize: number) {
    setPageSize(nextSize);
    setCurrentPage(1);
    try {
      localStorage.setItem("gastromap_page_size", String(nextSize));
    } catch {
      // Ignorar errores de almacenamiento
    }
  }
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (searchInputRef.current && window.innerWidth >= 1024) {
        e.preventDefault();
        searchInputRef.current.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const [selectedTowns, setSelectedTowns] = useState<string[]>([]);
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const urlHydratedRef = useRef(false);

  function toggleCountry(country: string) {
    setSelectedCountries((prev) =>
      prev.includes(country) ? prev.filter((c) => c !== country) : [...prev, country]
    );
    setSelectedCities([]);
    setSelectedTowns([]);
  }

  function toggleCity(city: string) {
    setSelectedCities((prev) =>
      prev.includes(city) ? prev.filter((c) => c !== city) : [...prev, city]
    );
    setSelectedTowns([]);
  }

  function toggleTown(town: string) {
    setSelectedTowns((prev) =>
      prev.includes(town) ? prev.filter((t) => t !== town) : [...prev, town]
    );
  }

  // Atajo global Ctrl+K / ⌘+K y botón lupa móvil para abrir la paleta de comandos
  useEffect(() => {
    function onGlobalKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    }
    function onOpenPaletteEvent() {
      setIsCommandPaletteOpen(true);
    }
    window.addEventListener("keydown", onGlobalKeyDown);
    window.addEventListener(MOBILE_NAV_EVENTS.OPEN_COMMAND_PALETTE, onOpenPaletteEvent);
    return () => {
      window.removeEventListener("keydown", onGlobalKeyDown);
      window.removeEventListener(MOBILE_NAV_EVENTS.OPEN_COMMAND_PALETTE, onOpenPaletteEvent);
    };
  }, []);

  // Restaurar filtros desde los query params de la URL al montar
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    const city = params.get("city");
    const country = params.get("country");
    const price = params.get("price");
    const exp = params.get("exp");
    const occ = params.get("occ");
    const tag = params.get("tag");
    const towns = params.get("towns");
    const mine = params.get("mine");
    const focus = params.get("focus");
    const pinLat = params.get("pinLat");
    const pinLng = params.get("pinLng");
    const rParam = params.get("r");

    if (q) setTextSearch(q);
    if (city && city !== "all") setSelectedCities(city.split(",").filter(Boolean));
    if (country && country !== "all") setSelectedCountries(country.split(",").filter(Boolean));
    if (price) setSelectedPrices(price.split(",").filter(Boolean));
    if (exp === "visited_by_me" || exp === "untried") {
      setExperienceFilter(exp);
    } else if (exp === "favorite") {
      setOnlyFavorites(true);
    } else if (exp === "pending") {
      setOnlyPending(true);
    }
    if (params.get("fav") === "1") setOnlyFavorites(true);
    if (params.get("pending") === "1") setOnlyPending(true);
    if (occ) setSelectedOccasions(occ.split(",").filter(Boolean));
    if (tag) setSelectedTags(tag.split(",").filter(Boolean));
    if (towns) setSelectedTowns(towns.split(",").filter(Boolean));
    if (mine === "1") setOnlyAddedByMe(true);
    if (params.get("untriedGroup") === "1") setOnlyGroupUntried(true);
    if (params.get("closed") === "1") setShowClosedPlaces(true);
    const pollParam = params.get("poll");
    if (pollParam) {
      setInitialPollId(pollParam);
      setIsPollsOpen(true);
    } else if (params.get("polls") === "1") {
      setPollPreselectedIds([]);
      setInitialPollId(null);
      setIsPollsOpen(true);
    }
    if (params.get("random") === "1") {
      setIsRandomModalOpen(true);
    }
    if (focus) setPendingFocusId(focus);
    if (pinLat && pinLng) {
      const latNum = Number(pinLat);
      const lngNum = Number(pinLng);
      if (
        Number.isFinite(latNum) &&
        Number.isFinite(lngNum) &&
        latNum >= -90 &&
        latNum <= 90 &&
        lngNum >= -180 &&
        lngNum <= 180
      ) {
        setCustomMapPoint({ latitude: latNum, longitude: lngNum });
        if (rParam) {
          const rNum = Number(rParam);
          if (Number.isFinite(rNum) && rNum > 0) setRadiusKm(rNum);
        }
      }
    }

    urlHydratedRef.current = true;
  }, []);

  useEffect(() => {
    const onOpenPoll = (e: Event) => {
      const detail = (e as CustomEvent<{ pollId?: string }>).detail;
      setPollPreselectedIds([]);
      setInitialPollId(detail?.pollId || null);
      setIsPollsOpen(true);
    };
    const onFocusPlace = (e: Event) => {
      const detail = (e as CustomEvent<{ placeId?: string }>).detail;
      if (detail?.placeId) {
        setPendingFocusId(detail.placeId);
      }
    };
    const onFilterList = (e: Event) => {
      const detail = (e as CustomEvent<{
        id: string;
        name: string;
        icon: string;
        placeIds: string[];
      }>).detail;
      if (detail && Array.isArray(detail.placeIds)) {
        setActiveListFilter(detail);
        setCurrentPage(1);
        toast(t("lists.filtered_on_map_toast", { name: detail.name }), { kind: "success" });
        try {
          sessionStorage.removeItem("gastromap_pending_list_filter");
        } catch {
          // Silencioso
        }
      }
    };
    try {
      const pendingRaw = sessionStorage.getItem("gastromap_pending_list_filter");
      if (pendingRaw) {
        const parsed = JSON.parse(pendingRaw);
        if (parsed && Array.isArray(parsed.placeIds)) {
          setActiveListFilter(parsed);
          setCurrentPage(1);
        }
        sessionStorage.removeItem("gastromap_pending_list_filter");
      }
    } catch {
      // Silencioso
    }
    window.addEventListener("gastromap:open-poll", onOpenPoll);
    window.addEventListener("gastromap:focus-place", onFocusPlace);
    window.addEventListener("gastromap:filter-list", onFilterList);
    return () => {
      window.removeEventListener("gastromap:open-poll", onOpenPoll);
      window.removeEventListener("gastromap:focus-place", onFocusPlace);
      window.removeEventListener("gastromap:filter-list", onFilterList);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sincronizar filtros activos con la URL para compartir vistas filtradas
  useEffect(() => {
    if (typeof window === "undefined" || !urlHydratedRef.current) return;
    const params = new URLSearchParams();
    if (deferredTextSearch.trim()) params.set("q", deferredTextSearch.trim());
    if (selectedCities.length > 0) params.set("city", selectedCities.join(","));
    if (selectedCountries.length > 0) params.set("country", selectedCountries.join(","));
    if (selectedPrices.length > 0) params.set("price", selectedPrices.join(","));
    if (experienceFilter !== "all") params.set("exp", experienceFilter);
    if (onlyFavorites) params.set("fav", "1");
    if (onlyPending) params.set("pending", "1");
    if (selectedOccasions.length > 0) params.set("occ", selectedOccasions.join(","));
    if (selectedTags.length > 0) params.set("tag", selectedTags.join(","));
    if (selectedTowns.length > 0) params.set("towns", selectedTowns.join(","));
    if (onlyAddedByMe) params.set("mine", "1");
    if (onlyGroupUntried) params.set("untriedGroup", "1");
    if (showClosedPlaces) params.set("closed", "1");
    if (customMapPoint) {
      params.set("pinLat", customMapPoint.latitude.toFixed(6));
      params.set("pinLng", customMapPoint.longitude.toFixed(6));
      if (radiusKm !== null) params.set("r", String(radiusKm));
    }

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [
    deferredTextSearch,
    selectedCities,
    selectedCountries,
    selectedPrices,
    experienceFilter,
    onlyFavorites,
    onlyPending,
    selectedOccasions,
    selectedTags,
    selectedTowns,
    onlyAddedByMe,
    onlyGroupUntried,
    showClosedPlaces,
    customMapPoint,
    radiusKm,
  ]);

  async function handleShareFilteredView() {
    if (typeof window === "undefined") return;
    const ok = await copyText(window.location.href);
    if (ok) {
      toast(t("places.share_view_copied"), { kind: "success" });
    }
  }

  // Caché offline de favoritos / pendientes (escritura diferida para no bloquear el hilo principal)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const timer = window.setTimeout(() => {
      try {
        const offlineCollection = placesData
          .filter((p) => p.isFavorite || p.personalStatus === "pending")
          .map((p) => ({
            id: p.id,
            name: p.name,
            city: p.city,
            country: p.country,
            address: p.address,
            priceRange: p.priceRange,
            latitude: p.latitude,
            longitude: p.longitude,
            googleMapsUrl: p.googleMapsUrl,
            isFavorite: p.isFavorite,
            personalStatus: p.personalStatus,
            rating: p.rating,
          }));
        localStorage.setItem(
          "gastromap_offline_collection_v1",
          JSON.stringify({
            updatedAt: new Date().toISOString(),
            places: offlineCollection,
          })
        );
      } catch {
        // Ignorar si localStorage no está disponible
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [placesData]);

  const toggleComparePlace = useCallback((placeId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(placeId)) return prev.filter((id) => id !== placeId);
      if (prev.length >= 3) return [...prev.slice(1), placeId];
      return [...prev, placeId];
    });
  }, []);

  // Geolocalización
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Ordenación de resultados
  const [sortBy, setSortBy] = useState<
    "recent" | "for_you" | "distance" | "name" | "price_asc" | "price_desc" | "rating"
  >("recent");

  const tasteProfile = useMemo(() => buildTasteProfile(placesData), [placesData]);
  const tasteSummary = useMemo(() => getTasteSummary(tasteProfile), [tasteProfile]);

  // Filtros guardados personales
  const [savedFilters, setSavedFilters] = useState<SavedFilterItem[]>(initialSavedFilters);
  const [isSaveFilterOpen, setIsSaveFilterOpen] = useState(false);
  const [newFilterName, setNewFilterName] = useState("");
  const [savingFilter, setSavingFilter] = useState(false);

  async function handleSaveCurrentFilter(e: React.FormEvent) {
    e.preventDefault();
    if (!newFilterName.trim() || savingFilter) return;
    setSavingFilter(true);
    const criteria = buildSavedFilterCriteria({
      textSearch,
      selectedCountries,
      selectedCities,
      selectedTowns,
      selectedOccasions,
      selectedTags,
      selectedDishes,
      selectedPrices,
      minRating,
      experienceFilter,
      onlyFavorites,
      onlyPending,
      selectedFriendIds,
      friendsFilterMode,
      includeMeWithFriends,
      onlyAddedByMe,
      onlyGroupUntried,
      onlyGroupGems,
      onlyWithDishes,
      selectedSpaceFilterIds,
      showClosedPlaces,
      radiusKm,
      sortBy,
    });
    const res = await createSavedFilterAction(newFilterName, criteria);
    setSavingFilter(false);
    if (res.success && res.filter) {
      setSavedFilters((prev) => [res.filter!, ...prev]);
      setNewFilterName("");
      setIsSaveFilterOpen(false);
    } else if (res.error) {
      toast(res.error, { kind: "error" });
    }
  }

  function handleApplySavedFilter(item: SavedFilterItem) {
    const next = normalizeSavedFilterCriteria(item.criteria);
    setTextSearch(next.textSearch);
    setSelectedCountries(next.selectedCountries);
    setSelectedCities(next.selectedCities);
    setSelectedTowns(next.selectedTowns);
    setSelectedOccasions(next.selectedOccasions);
    setSelectedTags(next.selectedTags);
    setSelectedDishes(next.selectedDishes);
    setSelectedPrices(next.selectedPrices);
    setMinRating(next.minRating);
    setExperienceFilter(next.experienceFilter);
    setOnlyFavorites(next.onlyFavorites);
    setOnlyPending(next.onlyPending);
    setSelectedFriendIds(next.selectedFriendIds);
    setFriendsFilterMode(next.friendsFilterMode);
    setIncludeMeWithFriends(next.includeMeWithFriends);
    setOnlyAddedByMe(next.onlyAddedByMe);
    setOnlyGroupUntried(next.onlyGroupUntried);
    setOnlyGroupGems(next.onlyGroupGems);
    setOnlyWithDishes(next.onlyWithDishes);
    setSelectedSpaceFilterIds(next.selectedSpaceFilterIds);
    setShowClosedPlaces(next.showClosedPlaces);
    setSortBy(next.sortBy);
    setMapBoundsFilter(null);
    setActiveListFilter(null);
    setSelectedPlaceId(null);
    setCurrentPage(1);
    if (next.radiusKm) {
      setRadiusKm(next.radiusKm);
      if (!userLocation && !customMapPoint) handleRequestLocation();
    } else {
      setRadiusKm(null);
      setCustomMapPoint(null);
    }
  }

  async function handleDeleteSavedFilter(filterId: string) {
    const res = await deleteSavedFilterAction(filterId);
    if (res.success) {
      setSavedFilters((prev) => prev.filter((f) => f.id !== filterId));
    }
  }

  // Alternar selección de ocasión acumulable
  function toggleOccasion(occId: string) {
    setSelectedOccasions((prev) =>
      prev.includes(occId) ? prev.filter((id) => id !== occId) : [...prev, occId]
    );
  }

  // Alternar selección de etiqueta acumulable
  function toggleTag(tagId: string) {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  }

  // Alternar selección de precio acumulable
  function togglePrice(price: string) {
    setSelectedPrices((prev) =>
      prev.includes(price) ? prev.filter((p) => p !== price) : [...prev, price]
    );
  }

  // Solicitar ubicación al navegador
  function handleRequestLocation() {
    if (!navigator.geolocation) {
      setLocationError(t("places.geo_not_supported"));
      return;
    }

    setIsLocating(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setIsLocating(false);
        if (!radiusKm) setRadiusKm(10);
        setSortBy("distance");
      },
      (error) => {
        setIsLocating(false);
        if (error.code === error.PERMISSION_DENIED) {
          setLocationError(t("places.geo_permission_denied"));
        } else {
          setLocationError(t("places.geo_unavailable"));
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }

  function handleDisableLocation() {
    setUserLocation(null);
    setRadiusKm(null);
    setLocationError(null);
    setSortBy((prev) => (prev === "distance" ? "recent" : prev));
  }

  function resetAllFilters() {
    setSelectedOccasions([]);
    setSelectedTags([]);
    setSelectedDishes([]);
    setSelectedPrices([]);
    setSelectedCountries([]);
    setSelectedCities([]);
    setSelectedTowns([]);
    setExperienceFilter("all");
    setOnlyFavorites(false);
    setOnlyPending(false);
    setMinRating(null);
    setMinComments(null);
    setSelectedFriendIds([]);
    setFriendsFilterMode("untried_or_pending");
    setIncludeMeWithFriends(true);
    setOnlyAddedByMe(false);
    setOnlyGroupUntried(false);
    setOnlyGroupGems(false);
    setOnlyWithDishes(false);
    setSelectedSpaceFilterIds([]);
    setShowClosedPlaces(false);
    setTextSearch("");
    setUserLocation(null);
    setRadiusKm(null);
    setMapBoundsFilter(null);
    setCustomMapPoint(null);
    setActiveListFilter(null);
  }

  const handleFindNearbyPlace = useCallback(
    (target: { name: string; latitude: number; longitude: number }) => {
      setCustomMapPoint({ latitude: target.latitude, longitude: target.longitude });
      setRadiusKm(1);
      setSortBy("distance");
      setSelectedPlaceId(null);
      setCurrentPage(1);
      toast(t("places.nearby_place_toast", { name: target.name }), { kind: "info" });
    },
    [toast, t]
  );

  // Lista única de países y ciudades filtradas con contadores (incluye sedes adicionales)
  const { allCountries, countryCounts, availableCities, cityCounts } = useMemo(() => {
    const cMap = new Map<string, number>();
    placesData.forEach((p) => {
      const uniqueCountries = new Set<string>();
      const locations = [
        { city: p.city, address: p.address, country: p.country },
        ...(p.extraLocations || []),
      ];
      for (const loc of locations) {
        const parsed = parseCityCountry(loc.city, loc.address);
        const effectiveCountry = loc.country || parsed.country;
        if (effectiveCountry) uniqueCountries.add(effectiveCountry);
      }
      uniqueCountries.forEach((c) => cMap.set(c, (cMap.get(c) || 0) + 1));
    });
    const countries = Array.from(cMap.keys()).sort(
      (a, b) => (cMap.get(b) || 0) - (cMap.get(a) || 0) || a.localeCompare(b)
    );

    const cityMap = new Map<string, number>();
    placesData.forEach((p) => {
      const uniqueCities = new Set<string>();
      const locations = [
        { city: p.city, address: p.address, country: p.country },
        ...(p.extraLocations || []),
      ];
      for (const loc of locations) {
        const parsed = parseCityCountry(loc.city, loc.address);
        const effectiveCountry = loc.country || parsed.country;
        if (selectedCountries.length === 0 || selectedCountries.includes(effectiveCountry)) {
          const filterCity = resolveFilterCity(loc.city, loc.address, loc.country);
          if (filterCity) uniqueCities.add(filterCity);
        }
      }
      uniqueCities.forEach((fc) => cityMap.set(fc, (cityMap.get(fc) || 0) + 1));
    });
    const cities = Array.from(cityMap.keys()).sort(
      (a, b) => (cityMap.get(b) || 0) - (cityMap.get(a) || 0) || a.localeCompare(b)
    );

    return {
      allCountries: countries,
      countryCounts: cMap,
      availableCities: cities,
      cityCounts: cityMap,
    };
  }, [placesData, selectedCountries]);

  // Pueblos / municipios disponibles cuando se selecciona una o varias ciudades/provincias de España
  const availableTowns = useMemo(() => {
    if (selectedCities.length === 0) return [] as Array<{ name: string; count: number }>;
    const counts = new Map<string, number>();
    placesData.forEach((p) => {
      const uniqueTowns = new Set<string>();
      const locations = [
        { city: p.city, address: p.address, country: p.country },
        ...(p.extraLocations || []),
      ];
      for (const loc of locations) {
        const parsed = parseCityCountry(loc.city, loc.address);
        const effectiveCountry = loc.country || parsed.country;
        if (effectiveCountry !== "España") continue;
        if (selectedCountries.length > 0 && !selectedCountries.includes(effectiveCountry)) continue;
        const filterCity = resolveFilterCity(loc.city, loc.address, loc.country);
        if (!selectedCities.includes(filterCity)) continue;
        const rawTown = parsed.city.trim();
        if (rawTown) uniqueTowns.add(rawTown);
      }
      uniqueTowns.forEach((tName) => counts.set(tName, (counts.get(tName) || 0) + 1));
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es"));
  }, [placesData, selectedCountries, selectedCities]);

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
        count: countryCounts.get(c) || 0,
      };
    });
  }, [allCountries, countryCounts, locale]);

  const cityOptions = useMemo(() => {
    return availableCities.map((city) => ({
      value: city,
      label: city,
      count: cityCounts.get(city) || 0,
    }));
  }, [availableCities, cityCounts]);

  const townOptions = useMemo(() => {
    return availableTowns.map((tw) => ({
      value: tw.name,
      label: tw.name,
      count: tw.count,
    }));
  }, [availableTowns]);

  // Pre-indexar texto normalizado una única vez cuando cambia el catálogo (búsqueda O(1) en CPU por tecla)
  const tagSynonymsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const tg of tagsList) {
      if (Array.isArray(tg.synonyms) && tg.synonyms.length > 0) {
        map.set(normalizeSearchText(tg.name), tg.synonyms);
      }
    }
    return map;
  }, [tagsList]);
  const searchIndexMap = useMemo(
    () => buildSearchIndexMap(placesData, tagSynonymsMap),
    [placesData, tagSynonymsMap]
  );

  const closedPlacesCount = useMemo(
    () => placesData.filter((p) => p.isClosed).length,
    [placesData]
  );

  const postVisitReminder = useMemo(
    () => pickPostVisitReminderPlace(placesData, dismissedPostVisitIds, recentVisitedPlaceId),
    [placesData, dismissedPostVisitIds, recentVisitedPlaceId]
  );

  const groupGemsCount = useMemo(
    () => (workspaceMode === "personal" ? 0 : countGroupGems(placesData, currentUserId)),
    [placesData, currentUserId, workspaceMode]
  );

  const forNowOccasionIds = useMemo(
    () => getTimeBasedOccasionIds(new Date().getHours(), occasionsList),
    [occasionsList]
  );

  const isForNowActive =
    forNowOccasionIds.length > 0 &&
    selectedOccasions.length === forNowOccasionIds.length &&
    forNowOccasionIds.every((id) => selectedOccasions.includes(id));

  function handleApplyForNowPreset() {
    if (isForNowActive) {
      setSelectedOccasions([]);
      setCurrentPage(1);
      return;
    }
    const matchedIds = getTimeBasedOccasionIds(new Date().getHours(), occasionsList);
    setSelectedOccasions(matchedIds);
    setShowClosedPlaces(false);
    setCurrentPage(1);
    const matchedNames = occasionsList
      .filter((o) => matchedIds.includes(o.id))
      .map((o) => o.name);
    toast(
      matchedNames.length > 0
        ? t("places.for_now_toast", { occasions: matchedNames.join(", ") })
        : t("places.for_now_empty_toast"),
      { kind: "info" }
    );
  }

  // Filtrado y cálculo de distancias
  const filteredPlaces = useMemo(
    () =>
      filterAndSortPlaces({
        placesData,
        searchIndexMap,
        textSearch: deferredTextSearch,
        selectedOccasions,
        selectedTags,
        selectedDishes,
        selectedPrices,
        selectedCountries,
        selectedCities,
        selectedTowns,
        workspaceMode,
        selectedSpaceFilterIds,
        experienceFilter,
        onlyFavorites,
        onlyPending,
        minRating,
        minComments,
        selectedFriendIds,
        friendsFilterMode,
        includeMeWithFriends,
        onlyAddedByMe,
        onlyGroupUntried,
        onlyGroupGems,
        onlyWithDishes,
        showClosedPlaces,
        currentUserId,
        userLocation,
        customMapPoint,
        radiusKm,
        mapBoundsFilter,
        activeListPlaceIds: activeListFilter?.placeIds ?? null,
        sortBy,
        tasteProfile,
      }),
    [
      placesData,
      searchIndexMap,
      deferredTextSearch,
      selectedOccasions,
      selectedTags,
      selectedDishes,
      selectedPrices,
      selectedCountries,
      selectedCities,
      selectedTowns,
      workspaceMode,
      selectedSpaceFilterIds,
      experienceFilter,
      onlyFavorites,
      onlyPending,
      minRating,
      minComments,
      selectedFriendIds,
      onlyAddedByMe,
      onlyGroupUntried,
      onlyGroupGems,
      onlyWithDishes,
      showClosedPlaces,
      friendsFilterMode,
      includeMeWithFriends,
      currentUserId,
      userLocation,
      customMapPoint,
      radiusKm,
      mapBoundsFilter,
      activeListFilter,
      sortBy,
      tasteProfile,
    ]
  );

  // Al cambiar filtros, resetear a la primera página
  useEffect(() => {
    setCurrentPage(1);
  }, [
    deferredTextSearch,
    selectedOccasions,
    selectedTags,
    selectedPrices,
    selectedCountries,
    selectedCities,
    selectedTowns,
    workspaceMode,
    selectedSpaceFilterIds,
    experienceFilter,
    minRating,
    minComments,
    selectedFriendIds,
    onlyAddedByMe,
    onlyGroupUntried,
    onlyFavorites,
    onlyPending,
    selectedDishes,
    onlyGroupGems,
    onlyWithDishes,
    activeListFilter,
    mapBoundsFilter,
    customMapPoint,
    showClosedPlaces,
    friendsFilterMode,
    includeMeWithFriends,
    radiusKm,
    sortBy,
  ]);

  // Alternar filtros directamente desde badges clicables de tarjetas
  const handleFilterOccasionFromCard = useCallback((occId: string) => {
    setSelectedOccasions((prev) =>
      prev.includes(occId) ? prev.filter((id) => id !== occId) : [...prev, occId]
    );
    setCurrentPage(1);
  }, []);

  const handleFilterTagFromCard = useCallback((tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
    setCurrentPage(1);
  }, []);

  const handleFilterCityFromCard = useCallback((cityKey: string) => {
    setSelectedCities((prev) =>
      prev.includes(cityKey) ? prev.filter((c) => c !== cityKey) : [...prev, cityKey]
    );
    setSelectedTowns([]);
    setCurrentPage(1);
  }, []);

  // Cálculo de locales paginados
  const totalPages = Math.max(1, Math.ceil(filteredPlaces.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedPlaces = useMemo(() => {
    return filteredPlaces.slice(startIndex, startIndex + pageSize);
  }, [filteredPlaces, startIndex, pageSize]);

  const visitedFilteredCount = useMemo(
    () =>
      filteredPlaces.filter(
        (p) => p.personalStatus === "visited" || (p.rating !== null && (p.rating ?? 0) > 0)
      ).length,
    [filteredPlaces]
  );
  const visitedFilteredPct =
    filteredPlaces.length > 0 ? Math.round((visitedFilteredCount / filteredPlaces.length) * 100) : 0;

  const selectedPlace = useMemo(
    () => (selectedPlaceId ? filteredPlaces.find((p) => p.id === selectedPlaceId) || null : null),
    [filteredPlaces, selectedPlaceId]
  );

  // Enfocar automáticamente un sitio recién añadido o editado (?focus=id)
  useEffect(() => {
    if (!pendingFocusId) return;
    const placeIndex = filteredPlaces.findIndex((p) => p.id === pendingFocusId);
    if (placeIndex === -1) return;

    setSelectedPlaceId(pendingFocusId);
    const targetPage = Math.floor(placeIndex / pageSize) + 1;
    if (targetPage !== currentPage) {
      setCurrentPage(targetPage);
    }

    const focusTargetId = pendingFocusId;
    setPendingFocusId(null);

    if (typeof window !== "undefined") {
      const scrollToCard = () => {
        const el = document.getElementById(`place-card-${focusTargetId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      };
      setTimeout(scrollToCard, 80);
      setTimeout(scrollToCard, 250);
    }
  }, [pendingFocusId, filteredPlaces, pageSize, currentPage]);

  function handlePageChange(newPage: number) {
    if (newPage < 1 || newPage > totalPages) return;
    setCurrentPage(newPage);
    if (typeof window !== "undefined") {
      const el = document.getElementById("places-list-top");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  // Manejar clic en "Ver en mapa" desde una tarjeta (referencia estable para React.memo en PlaceCard)
  const handleSelectOnMap = useCallback((placeId: string, targetKey?: string) => {
    setSelectedPlaceId(placeId);
    focusNonceRef.current += 1;
    setFocusedMapTarget({
      key: targetKey || placeId,
      nonce: focusNonceRef.current,
    });
    setActiveMobileView("map");
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      window.scrollTo({ top: 180, behavior: "smooth" });
    }
  }, []);

  // Manejar selección de un lugar para enfocarlo y hacer scroll en la lista
  function handleSelectInList(placeId: string) {
    setSelectedPlaceId(placeId);
    setActiveMobileView("list");

    const placeIndex = filteredPlaces.findIndex((p) => p.id === placeId);
    if (placeIndex !== -1) {
      const targetPage = Math.floor(placeIndex / pageSize) + 1;
      if (targetPage !== currentPage) {
        setCurrentPage(targetPage);
      }
    }

    setTimeout(() => {
      const el = document.getElementById(`place-card-${placeId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 150);
  }

  // Manejar selección de un lugar desde una chincheta del mapa
  const handleSelectPlaceFromMap = useCallback(
    (placeId: string | null) => {
      setSelectedPlaceId(placeId);
      if (!placeId) {
        setFocusedMapTarget(null);
        return;
      }

      // 1. Encontrar la página donde está este lugar dentro de los resultados filtrados
      const placeIndex = filteredPlaces.findIndex((p) => p.id === placeId);
      if (placeIndex !== -1) {
        const targetPage = Math.floor(placeIndex / pageSize) + 1;
        setCurrentPage((prev) => (prev !== targetPage ? targetPage : prev));
      }

      // 2. En pantallas de escritorio (donde la lista siempre está visible), desplazar suavemente hasta la tarjeta
      if (typeof window !== "undefined" && window.innerWidth >= 1024) {
        const scrollToCard = () => {
          const el = document.getElementById(`place-card-${placeId}`);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        };
        setTimeout(scrollToCard, 50);
        setTimeout(scrollToCard, 150);
      }
    },
    [filteredPlaces, pageSize]
  );

  // Categorías ordenadas por frecuencia de locales asociados (las más usadas primero)
  const sortedOccasions = useMemo(() => {
    return [...occasionsList].sort(
      (a, b) => (b.placesCount || 0) - (a.placesCount || 0) || a.name.localeCompare(b.name)
    );
  }, [occasionsList]);

  // Etiquetas ordenadas por frecuencia de uso (las más usadas primero)
  const sortedTags = useMemo(() => {
    return [...tagsList].sort(
      (a, b) => (b.placesCount || 0) - (a.placesCount || 0) || a.name.localeCompare(b.name)
    );
  }, [tagsList]);

  const availableTagNames = useMemo(() => tagsList.map((t) => t.name), [tagsList]);

  const dishesList = useMemo(() => {
    const byNorm = new Map<string, { normalizedName: string; name: string; placesCount: number; totalVotes: number }>();
    for (const p of placesData) {
      for (const d of p.dishes || []) {
        const cur = byNorm.get(d.normalizedName);
        if (cur) {
          cur.placesCount += 1;
          cur.totalVotes += d.votesCount;
        } else {
          byNorm.set(d.normalizedName, {
            normalizedName: d.normalizedName,
            name: d.name,
            placesCount: 1,
            totalVotes: d.votesCount,
          });
        }
      }
    }
    return Array.from(byNorm.values()).sort(
      (a, b) => b.totalVotes - a.totalVotes || b.placesCount - a.placesCount || a.name.localeCompare(b.name)
    );
  }, [placesData]);

  const withDishesCount = useMemo(
    () => placesData.filter((p) => (p.dishes?.length || 0) > 0).length,
    [placesData]
  );

  const activeFiltersCount =
    selectedOccasions.length +
    selectedTags.length +
    selectedDishes.length +
    selectedPrices.length +
    selectedCountries.length +
    selectedCities.length +
    selectedTowns.length +
    (experienceFilter !== "all" ? 1 : 0) +
    (onlyFavorites ? 1 : 0) +
    (onlyPending ? 1 : 0) +
    (minRating !== null ? 1 : 0) +
    (minComments !== null ? 1 : 0) +
    (selectedFriendIds.length > 0 ? 1 : 0) +
    (onlyAddedByMe ? 1 : 0) +
    (onlyGroupUntried ? 1 : 0) +
    (onlyGroupGems ? 1 : 0) +
    (onlyWithDishes ? 1 : 0) +
    (userLocation ? 1 : 0) +
    (customMapPoint ? 1 : 0) +
    (mapBoundsFilter ? 1 : 0) +
    (activeListFilter ? 1 : 0) +
    (textSearch.trim() ? 1 : 0);

  const activeListRoutePoints = useMemo(() => {
    if (!activeListFilter) return undefined;
    const byId = new Map(filteredPlaces.map((p) => [p.id, p]));
    const pts: Array<[number, number]> = [];
    for (const pid of activeListFilter.placeIds) {
      const pl = byId.get(pid);
      if (pl && pl.latitude != null && pl.longitude != null) {
        pts.push([Number(pl.latitude), Number(pl.longitude)]);
      }
    }
    return pts.length >= 2 ? pts : undefined;
  }, [activeListFilter, filteredPlaces]);

  const otherCommunityUsers = useMemo(
    () => communityUsers.filter((u) => u.id !== currentUserId),
    [communityUsers, currentUserId]
  );

  // Si hay filtros activos sobre un grupo único con 2..8 locales abiertos, ofrecer enviarlos directo a votación
  const quickPollCandidateIds = useMemo(() => {
    if (workspaceMode === "personal" || activeFiltersCount === 0) return [];
    const eligible = filteredPlaces.filter((p) => Boolean(p.groupId) && !p.isClosed);
    if (eligible.length < 2 || eligible.length > 8) return [];
    const groups = new Set(eligible.map((p) => p.groupId));
    return groups.size === 1 ? eligible.map((p) => p.id) : [];
  }, [workspaceMode, activeFiltersCount, filteredPlaces]);

  const friendSelectOptions = useMemo(
    () =>
      otherCommunityUsers.map((u) => ({
        value: u.id,
        label: u.username ? `@${u.username}` : u.name,
        subtitle: u.username ? u.name : undefined,
      })),
    [otherCommunityUsers]
  );

  const isFiltered =
    activeFiltersCount > 0 ||
    (workspaceMode === "all" && selectedSpaceFilterIds.length > 0) ||
    radiusKm != null;

  return (
    <div className="w-full space-y-4">
      {/* Banner de modo offline y sincronización de cola IndexedDB */}
      <OfflineSyncBanner />

      <ExplorerBanners
        workspaceMode={workspaceMode}
        activeSpaceName={activeSpaceName}
        placesCount={placesData.length}
        showOnboardingBanner={showOnboardingBanner}
        showWhatsNewBanner={showWhatsNewBanner}
        showMoreMenuTip={showMoreMenuTip}
        postVisitReminder={postVisitReminder}
        onDismissOnboarding={handleDismissOnboarding}
        onDismissWhatsNew={() => setShowWhatsNewBanner(false)}
        onDismissMoreMenuTip={() => setShowMoreMenuTip(false)}
        onPostVisitRated={(placeId, score, notes) => {
          handlePersonalUpdate(placeId, {
            rating: score,
            ...(notes !== undefined ? { privateNotes: notes } : {}),
          });
        }}
        onDismissPostVisit={handleDismissPostVisit}
        onDismissAllPostVisit={handleDismissAllPostVisit}
        onFocusPlace={handleSelectInList}
      />

      {/* =========================================================================
          0. CABECERA MÓVIL STITCH (Componente modular MobileFilterBar)
         ========================================================================= */}
      <MobileFilterBar
        textSearch={textSearch}
        onTextSearchChange={setTextSearch}
        showExtraFilters={isAssistantOpen}
        onToggleExtraFilters={() => setIsAssistantOpen((prev) => !prev)}
        activeFiltersCount={activeFiltersCount}
        activeMobileView={activeMobileView}
        onToggleMobileView={() =>
          setActiveMobileView((prev) => (prev === "map" ? "list" : "map"))
        }
        initialPlaces={placesData}
        filteredPlacesCount={filteredPlaces.length}
        experienceFilter={experienceFilter}
        onSelectExperience={(exp) => {
          setExperienceFilter(exp);
          setCurrentPage(1);
        }}
        onlyFavorites={onlyFavorites}
        onToggleFavorites={() => {
          setOnlyFavorites((v) => !v);
          setCurrentPage(1);
        }}
        onlyPending={onlyPending}
        onTogglePending={() => {
          setOnlyPending((v) => !v);
          setCurrentPage(1);
        }}
        sortedOccasions={sortedOccasions}
        selectedOccasions={selectedOccasions}
        onToggleOccasion={toggleOccasion}
        onClearOccasions={() => setSelectedOccasions([])}
        onApplyForNow={handleApplyForNowPreset}
        userLocation={userLocation}
        isLocating={isLocating}
        onToggleLocation={userLocation ? handleDisableLocation : handleRequestLocation}
        onOpenRandom={() => setIsRandomModalOpen(true)}
        onOpenAssistant={() => setIsAssistantOpen(true)}
        onResetFilters={resetAllFilters}
        onOpenBulkAddToList={() => setIsBulkAddListOpen(true)}
        isSaveFilterOpen={isSaveFilterOpen}
        onToggleSaveFilter={() => setIsSaveFilterOpen((v) => !v)}
        showPolls={canUsePolls && workspaceMode !== "personal"}
        openPollsCount={openPollsCount}
        onOpenPolls={() => {
          setPollPreselectedIds([]);
          setInitialPollId(null);
          setIsPollsOpen(true);
        }}
        quickNotesCount={quickNotes.length}
        onOpenQuickNotes={() => setIsQuickNotesOpen(true)}
        onOpenExportImport={() => setIsExportImportOpen(true)}
        onSelectForYou={() => setSortBy("for_you")}
        aiEnabled={aiEnabled}
        onOpenAiFilter={() => setIsAiFilterOpen(true)}
        aiSearchMode={aiSearchMode}
        aiSearchQuery={aiSearchQuery}
        aiSearchLoading={aiSearchLoading}
        onToggleAiSearchMode={() => setAiSearchMode((v) => !v)}
        onAiSearchQueryChange={setAiSearchQuery}
        onSubmitAiSearch={handleRunAiSearch}
        savedFilters={savedFilters}
        onApplySavedFilter={handleApplySavedFilter}
        onDeleteSavedFilter={handleDeleteSavedFilter}
      />

      <ExplorerSavedFiltersBar
        variant="mobile"
        mode="form"
        savedFilters={savedFilters}
        isSaveFilterOpen={isSaveFilterOpen}
        newFilterName={newFilterName}
        savingFilter={savingFilter}
        onFilterNameChange={setNewFilterName}
        onSaveFilter={handleSaveCurrentFilter}
        onCloseSaveForm={() => setIsSaveFilterOpen(false)}
        onApplyFilter={handleApplySavedFilter}
        onDeleteFilter={handleDeleteSavedFilter}
      />

      {/* =========================================================================
          1. HERO ACTION HUB (Desktop): Búsqueda interactiva y botones de acción rápida
         ========================================================================= */}
      <section className="hidden lg:block bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-2 sm:px-3 border border-slate-200/70 dark:border-slate-800/70">
        <div className="flex flex-col md:flex-row items-center gap-2">
          {/* Buscador de texto en vivo redondeado estilo Stitch */}
          <div
            className={`relative flex-1 w-full flex items-center rounded-full px-3.5 py-1.5 transition-all ${
              aiEnabled && aiSearchMode
                ? "bg-indigo-50/80 dark:bg-indigo-950/40 ring-2 ring-indigo-500/40"
                : "bg-[#f2f3ff] dark:bg-slate-800/70 focus-within:ring-2 focus-within:ring-orange-500/50"
            }`}
          >
            <span
              className={`material-symbols-outlined text-lg mr-2 select-none shrink-0 ${
                aiEnabled && aiSearchMode
                  ? "text-indigo-600 dark:text-indigo-400"
                  : "text-orange-600"
              }`}
            >
              {aiEnabled && aiSearchMode ? "auto_awesome" : "search"}
            </span>
            <input
              ref={searchInputRef}
              type="text"
              value={aiEnabled && aiSearchMode ? aiSearchQuery : textSearch}
              onChange={(e) => {
                if (aiEnabled && aiSearchMode) {
                  setAiSearchQuery(e.target.value);
                } else {
                  setTextSearch(e.target.value);
                }
              }}
              onKeyDown={(e) => {
                if (aiEnabled && aiSearchMode && e.key === "Enter") {
                  e.preventDefault();
                  void handleRunAiSearch();
                }
              }}
              placeholder={
                aiEnabled && aiSearchMode
                  ? t("ai.search_bar_placeholder")
                  : t("places.search_placeholder")
              }
              className="w-full bg-transparent text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
            />
            {(aiEnabled && aiSearchMode ? aiSearchQuery : textSearch) && (
              <button
                type="button"
                onClick={() => {
                  if (aiEnabled && aiSearchMode) {
                    setAiSearchQuery("");
                  } else {
                    setTextSearch("");
                  }
                }}
                className="p-0.5 rounded-full text-slate-400 hover:text-red-500 cursor-pointer"
                title={t("places.clear_filter")}
              >
                <span className="material-symbols-outlined text-sm leading-none">close</span>
              </button>
            )}
            {aiEnabled && aiSearchMode && aiSearchQuery.trim() && (
              <button
                type="button"
                onClick={() => void handleRunAiSearch()}
                disabled={aiSearchLoading}
                className="ml-1 inline-flex items-center justify-center p-1 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white transition cursor-pointer shrink-0"
                title={t("ai.search_submit")}
                aria-label={t("ai.search_submit")}
              >
                <span
                  className={`material-symbols-outlined text-sm leading-none ${
                    aiSearchLoading ? "animate-spin" : ""
                  }`}
                >
                  {aiSearchLoading ? "progress_activity" : "arrow_forward"}
                </span>
              </button>
            )}
            {aiEnabled && (
              <button
                type="button"
                onClick={() => setAiSearchMode((prev) => !prev)}
                aria-pressed={aiSearchMode}
                aria-label={aiSearchMode ? t("ai.search_toggle_off") : t("ai.search_toggle_on")}
                title={aiSearchMode ? t("ai.search_toggle_off") : t("ai.search_toggle_on")}
                className={`inline-flex items-center gap-1 ml-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shrink-0 ${
                  aiSearchMode
                    ? "bg-indigo-600 text-white shadow-xs shadow-indigo-600/30"
                    : "bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:border-indigo-400"
                }`}
              >
                <span className="material-symbols-outlined text-[13px] leading-none">auto_awesome</span>
                <span>{t("ai.search_badge")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsCommandPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-0.5 ml-1.5 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[10px] font-bold text-slate-500 dark:text-slate-400 hover:text-orange-600 hover:border-orange-400 transition cursor-pointer shrink-0"
              title="Ctrl+K / ⌘K"
            >
              ⌘K
            </button>
          </div>

          {/* Acciones esenciales + menú desplegable «Más» para no abrumar */}
          <div className="flex items-center gap-1.5 w-full md:w-auto shrink-0 justify-between md:justify-start">
            {/* Cerca de mí */}
            {!userLocation ? (
              <button
                type="button"
                onClick={handleRequestLocation}
                disabled={isLocating}
                className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800/80 text-orange-600 dark:text-orange-400 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0 cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-base leading-none">{isLocating ? "hourglass_empty" : "near_me"}</span>
                <span className="hidden sm:inline">{isLocating ? t("places.locating") : t("places.near_me")}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-500 dark:text-blue-400 border border-blue-500/25 text-xs font-semibold shrink-0 gm-popover-in">
                <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                  <span className="gm-pin-pulse absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
                </span>
                <span className="text-xs">{t("places.location_active")}</span>
                <button
                  type="button"
                  onClick={handleDisableLocation}
                  aria-label={t("places.clear_filter")}
                  className="ml-1 text-slate-400 hover:text-red-400 cursor-pointer font-bold text-xs"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Entrada unificada «¿Dónde vamos?» */}
            <WhereToGoMenu
              isOpen={showWhereToGo}
              workspaceMode={workspaceMode}
              openPollsCount={openPollsCount}
              filteredPlacesCount={filteredPlaces.length}
              onToggle={() => {
                setShowMoreActions(false);
                setShowWhereToGo((prev) => !prev);
              }}
              onClose={() => setShowWhereToGo(false)}
              onOpenAssistant={() => setIsAssistantOpen(true)}
              onOpenRandom={() => setIsRandomModalOpen(true)}
              onOpenPolls={() => {
                setPollPreselectedIds([]);
                setInitialPollId(null);
                setIsPollsOpen(true);
              }}
              onSelectForYou={() => setSortBy("for_you")}
              aiEnabled={aiEnabled}
              onOpenAiFilter={() => setIsAiFilterOpen(true)}
            />

            {/* Menú desplegable de utilidades (Por completar, Importar/Exportar) */}
            <ExplorerMoreMenu
              isOpen={showMoreActions}
              quickNotesCount={quickNotes.length}
              onToggle={() => {
                setShowWhereToGo(false);
                setShowMoreActions((prev) => !prev);
              }}
              onClose={() => setShowMoreActions(false)}
              onOpenQuickNotes={() => setIsQuickNotesOpen(true)}
              onOpenExportImport={() => setIsExportImportOpen(true)}
            />

            {/* Botón Añadir */}
            <Link
              href="/new"
              className="flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs font-bold shadow-sm hover:shadow transition shrink-0 ml-0.5"
            >
              <span className="material-symbols-outlined text-base leading-none">add</span>
              <span>{t("places.add_new")}</span>
            </Link>
          </div>
        </div>
      </section>

      {locationError && (
        <div className="p-3 rounded-2xl bg-red-950/40 border border-red-900/50 text-red-400 text-xs flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <span className="material-symbols-outlined text-base leading-none">warning</span>
            <span>{locationError}</span>
          </span>
          <button
            onClick={() => setLocationError(null)}
            className="text-xs font-bold text-red-400 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Selector de Radio si Cerca de mí está activo */}
      {userLocation && (
        <ExplorerRadiusBar radiusKm={radiusKm} onSelectRadius={setRadiusKm} />
      )}

      {/* =========================================================================
          2. TAXONOMÍAS, FILTROS Y ESTADOS (Desktop): Fila 1 y Fila 2 estilo Stitch
         ========================================================================= */}
      <section className="hidden lg:flex flex-col gap-2.5 bg-white dark:bg-slate-900 px-3.5 py-2.5 rounded-2xl shadow-sm border border-slate-200/70 dark:border-slate-800/70">
        {/* Fila 1: Colección básica + botón «Filtros» (revelación progresiva) */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 ${
            showDesktopFiltersRow || activeFiltersCount > 0 || isSaveFilterOpen
              ? "border-b border-slate-100 dark:border-slate-800/60 pb-2"
              : ""
          }`}
        >
          <div className="relative flex items-stretch gap-1 bg-[#f2f3ff] dark:bg-slate-800/70 p-1 rounded-full overflow-x-auto scrollbar-none text-xs font-semibold">
            {[
              { key: "all", icon: null, iconClass: "", label: `${t("places.all")} (${experienceCounts.total})` },
              { key: "pending", icon: "schedule", iconClass: "text-orange-600 dark:text-orange-400", label: `${t("places.want_to_go")} (${experienceCounts.pending})` },
              { key: "favorite", icon: "star", iconClass: "text-amber-500", label: `${t("places.favorites")} (${experienceCounts.favorites})` },
              { key: "visited_by_me", icon: "check_circle", iconClass: "text-emerald-600 dark:text-emerald-400", label: `${t("places.visited")} (${experienceCounts.visited})` },
              { key: "untried", icon: "auto_awesome", iconClass: "text-amber-600 dark:text-amber-400", label: `${t("places.unexplored")} (${experienceCounts.untried})` },
            ].map((item) => {
              const isUntried = item.key === "untried";
              const active =
                item.key === "all"
                  ? experienceFilter === "all" && !onlyFavorites && !onlyPending
                  : item.key === "favorite"
                    ? onlyFavorites || experienceFilter === "favorite"
                    : item.key === "pending"
                      ? onlyPending || experienceFilter === "pending"
                      : experienceFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    if (item.key === "all") {
                      setExperienceFilter("all");
                      setOnlyFavorites(false);
                      setOnlyPending(false);
                    } else if (item.key === "favorite") {
                      setOnlyFavorites((v) => !v);
                      if (experienceFilter === "favorite") setExperienceFilter("all");
                    } else if (item.key === "pending") {
                      setOnlyPending((v) => !v);
                      if (experienceFilter === "pending") setExperienceFilter("all");
                    } else {
                      setExperienceFilter(active ? "all" : (item.key as typeof experienceFilter));
                    }
                    setCurrentPage(1);
                  }}
                  className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full whitespace-nowrap transition-colors duration-200 cursor-pointer ${active
                    ? isUntried
                      ? "bg-[#ffddb8] shadow-xs text-[#684000] font-black"
                      : "bg-slate-900 dark:bg-white shadow-xs text-white dark:text-slate-900 font-bold"
                    : isUntried
                      ? "text-amber-800 dark:text-amber-300 bg-amber-100/60 dark:bg-amber-950/40 hover:bg-amber-200/60 font-semibold"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 font-semibold"
                    }`}
                >
                  {item.icon && (
                    <span
                      className={`material-symbols-outlined ${isUntried ? "text-[14px]" : "text-[15px]"} leading-none ${active && !isUntried ? "text-current" : item.iconClass
                        }`}
                    >
                      {item.icon}
                    </span>
                  )}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs">
            {(showDesktopFiltersRow || activeFiltersCount > 0) && quickPollCandidateIds.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  setInitialPollId(null);
                  setPollPreselectedIds(quickPollCandidateIds);
                  setIsPollsOpen(true);
                }}
                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shrink-0 cursor-pointer shadow-2xs"
                title={t("polls.from_filters_btn", { count: quickPollCandidateIds.length })}
              >
                <span>🗳️</span>
                <span>{t("polls.from_filters_btn", { count: quickPollCandidateIds.length })}</span>
              </button>
            )}
            {(showDesktopFiltersRow || activeFiltersCount > 0) && filteredPlaces.length > 0 && (
              <button
                type="button"
                onClick={() => setIsBulkAddListOpen(true)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/50 text-xs font-semibold transition cursor-pointer"
                title={t("lists.bulk_add_view_tooltip", { count: String(filteredPlaces.length) })}
              >
                <span className="material-symbols-outlined text-sm leading-none">playlist_add</span>
                <span className="hidden sm:inline">{t("lists.bulk_add_view_btn")}</span>
              </button>
            )}
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={handleShareFilteredView}
                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-950/70 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-800/50 text-xs font-semibold transition cursor-pointer"
                title={t("places.share_view")}
              >
                <span className="material-symbols-outlined text-sm leading-none">share</span>
                <span className="hidden sm:inline">{t("places.share_view")}</span>
              </button>
            )}
            {(showDesktopFiltersRow || activeFiltersCount > 0) && (
              <button
                type="button"
                onClick={() => setIsSaveFilterOpen((v) => !v)}
                className="flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition cursor-pointer"
                title={t("places.save_filter_tooltip")}
              >
                <span className="material-symbols-outlined text-sm text-amber-600 leading-none">bookmark</span>
                <span>{t("places.save_filter")}</span>
              </button>
            )}
            <ExplorerSavedFiltersBar
              variant="desktop"
              mode="trigger"
              savedFilters={savedFilters}
              occasions={occasionsList}
              isSaveFilterOpen={isSaveFilterOpen}
              newFilterName={newFilterName}
              savingFilter={savingFilter}
              onFilterNameChange={setNewFilterName}
              onSaveFilter={handleSaveCurrentFilter}
              onCloseSaveForm={() => setIsSaveFilterOpen(false)}
              onApplyFilter={handleApplySavedFilter}
              onDeleteFilter={handleDeleteSavedFilter}
            />
            <button
              type="button"
              onClick={() => setShowDesktopFiltersRow((v) => !v)}
              aria-expanded={showDesktopFiltersRow || activeFiltersCount > 0}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer border ${
                showDesktopFiltersRow || activeFiltersCount > 0
                  ? "bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/60"
                  : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700"
              }`}
            >
              <span className="material-symbols-outlined text-sm leading-none">tune</span>
              <span>{t("places.more_filters")}</span>
              {activeFiltersCount > 0 && (
                <span
                  key={activeFiltersCount}
                  className="min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-black inline-flex items-center justify-center leading-none gm-pop"
                >
                  {activeFiltersCount}
                </span>
              )}
              <span
                className={`material-symbols-outlined text-sm leading-none transition-transform ${
                  showDesktopFiltersRow || activeFiltersCount > 0 ? "rotate-180" : ""
                }`}
              >
                expand_more
              </span>
            </button>
          </div>
        </div>

        <ExplorerSavedFiltersBar
          variant="desktop"
          mode="form"
          savedFilters={savedFilters}
          isSaveFilterOpen={isSaveFilterOpen}
          newFilterName={newFilterName}
          savingFilter={savingFilter}
          showDivider={showDesktopFiltersRow || activeFiltersCount > 0}
          onFilterNameChange={setNewFilterName}
          onSaveFilter={handleSaveCurrentFilter}
          onCloseSaveForm={() => setIsSaveFilterOpen(false)}
          onApplyFilter={handleApplySavedFilter}
          onDeleteFilter={handleDeleteSavedFilter}
        />

        {/* Fila 2: Segmentación por Grupos, Ubicación, Precios, Categorías y Tags (oculta hasta pulsar «Filtros») */}
        {(showDesktopFiltersRow || activeFiltersCount > 0) && (
        <div className="gm-panel-reveal flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {/* Filtro por Espacio (solo en vista combinada 'all') */}
            {workspaceMode === "all" && availableSpaces.length > 1 && (
              <div className="relative shrink-0">
                <button
                  ref={groupBtnRef}
                  type="button"
                  onClick={() => {
                    if (!isSpaceFilterOpen) {
                      updateGroupCoords();
                      setIsSpaceFilterOpen(true);
                    } else {
                      setIsSpaceFilterOpen(false);
                    }
                  }}
                  className={`px-3 py-1 rounded-full font-bold shrink-0 transition flex items-center gap-1.5 cursor-pointer text-xs border ${selectedSpaceFilterIds.length > 0
                    ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                    : "bg-[#f2f3ff] dark:bg-slate-800 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                >
                  <span className="material-symbols-outlined text-[15px] leading-none text-orange-600">
                    workspaces
                  </span>
                  <span>
                    {selectedSpaceFilterIds.length === 0
                      ? t("spaces.filter_by_space")
                      : selectedSpaceFilterIds.length === 1
                        ? availableSpaces.find((sp) => sp.id === selectedSpaceFilterIds[0])?.name || t("spaces.filter_by_space")
                        : `${selectedSpaceFilterIds.length} ${t("spaces.spaces_count_label")}`}
                  </span>
                  <span className="text-[10px]">{isSpaceFilterOpen ? "▲" : "▼"}</span>
                </button>

                {mounted && isSpaceFilterOpen && groupCoords &&
                  createPortal(
                    <div
                      ref={groupMenuRef}
                      style={{
                        position: "fixed",
                        top: `${groupCoords.top}px`,
                        left: `${groupCoords.left}px`,
                      }}
                      className="z-[9999] w-64 sm:w-72 max-h-64 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-3 space-y-2 text-left animate-in fade-in zoom-in-95 duration-100"
                    >
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-800">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {t("spaces.filter_by_space")}
                        </span>
                        {selectedSpaceFilterIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedSpaceFilterIds([])}
                            className="text-[10px] text-amber-500 font-semibold hover:underline cursor-pointer"
                          >
                            {t("places.clear_filter")}
                          </button>
                        )}
                      </div>

                      <div className="space-y-1">
                        {availableSpaces.map((sp) => {
                          const isSelected = selectedSpaceFilterIds.includes(sp.id);
                          return (
                            <button
                              key={sp.id}
                              type="button"
                              onClick={() => {
                                setSelectedSpaceFilterIds((prev) =>
                                  prev.includes(sp.id)
                                    ? prev.filter((id) => id !== sp.id)
                                    : [...prev, sp.id]
                                );
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between transition cursor-pointer ${isSelected
                                ? "bg-orange-600 text-white font-bold"
                                : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                                }`}
                            >
                              <span className="inline-flex items-center gap-1.5 truncate">
                                <span className="shrink-0">{sp.icon || "🍻"}</span>
                                <span className="truncate">{sp.name}</span>
                              </span>
                              {isSelected && <span className="text-xs">✓</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>,
                    document.body
                  )}
              </div>
            )}

            {/* Países (multiselección) */}
            {allCountries.length > 0 && (
              <MultiSearchableSelect
                values={selectedCountries}
                onChange={(vals) => {
                  setSelectedCountries(vals);
                  setSelectedCities([]);
                  setSelectedTowns([]);
                  setCurrentPage(1);
                }}
                options={countryOptions}
                placeholder={`${t("places.all_countries")} (${allCountries.length})`}
                clearLabel={t("places.clear_filter")}
                searchPlaceholder={t("location.country_placeholder")}
                icon={
                  <span className="material-symbols-outlined text-[16px] leading-none">
                    public
                  </span>
                }
                className="shrink-0"
              />
            )}

            {/* Ciudades / Provincias (multiselección) */}
            {availableCities.length > 0 && (
              <MultiSearchableSelect
                values={selectedCities}
                onChange={(vals) => {
                  setSelectedCities(vals);
                  setSelectedTowns([]);
                  setCurrentPage(1);
                }}
                options={cityOptions}
                placeholder={`${t("places.all_cities")} (${availableCities.length})`}
                clearLabel={t("places.clear_filter")}
                searchPlaceholder={t("location.city_placeholder")}
                icon={
                  <span className="material-symbols-outlined text-[16px] leading-none">
                    location_city
                  </span>
                }
                className="shrink-0"
              />
            )}

            {/* Pueblos / Municipios (multiselección cuando se elige provincia española con >1 localidad) */}
            {selectedCities.length > 0 && availableTowns.length > 1 && (
              <MultiSearchableSelect
                values={selectedTowns}
                onChange={(vals) => {
                  setSelectedTowns(vals);
                  setCurrentPage(1);
                }}
                options={townOptions}
                placeholder={`${t("places.towns_filter")} (${availableTowns.length})`}
                clearLabel={t("places.clear_filter")}
                searchPlaceholder={t("places.search_towns_placeholder")}
                icon={
                  <span className="material-symbols-outlined text-[16px] leading-none">
                    holiday_village
                  </span>
                }
                className="shrink-0 gm-popover-in"
              />
            )}

            {/* Precios */}
            {[
              { id: "€", label: "< 20 €" },
              { id: "€€", label: "20-30 €" },
              { id: "€€€", label: "30-40 €" },
              { id: "€€€€", label: "> 40 €" },
            ].map((item) => {
              const active = selectedPrices.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => togglePrice(item.id)}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 transition cursor-pointer ${active
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                >
                  {item.label}
                </button>
              );
            })}

            {/* Acceso rápido «Para ahora» según la hora del día (pulsando de nuevo se desactiva) */}
            {occasionsList.length > 0 && (
              <button
                type="button"
                onClick={handleApplyForNowPreset}
                aria-pressed={isForNowActive}
                className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 transition cursor-pointer flex items-center gap-1 border ${
                  isForNowActive
                    ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                    : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-amber-200/80 dark:border-amber-800/60 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                }`}
                title={t("places.for_now_tooltip")}
              >
                <span className="material-symbols-outlined text-[14px] leading-none">schedule</span>
                <span>{t("places.for_now_btn")}</span>
              </button>
            )}

            {/* Categorías destacadas */}
            {occasionsList.slice(0, 2).map((occ) => {
              const isSelected = selectedOccasions.includes(occ.id);
              return (
                <button
                  key={occ.id}
                  type="button"
                  onClick={() => toggleOccasion(occ.id)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 transition cursor-pointer flex items-center gap-1 ${isSelected
                    ? "bg-[#855300] text-white font-bold shadow-xs"
                    : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                >
                  <OccasionIcon icon={occ.icon} msClassName="text-[14px]" />
                  <span>{occ.name}</span>
                </button>
              );
            })}

            {/* Tags destacados */}
            {tagsList.slice(0, 2).map((tg) => {
              const isSelectedTag = selectedTags.includes(tg.id);
              return (
                <button
                  key={tg.id}
                  type="button"
                  onClick={() => toggleTag(tg.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition cursor-pointer ${isSelectedTag
                    ? "bg-orange-600 text-white font-bold"
                    : "bg-[#f2f3ff] dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
                    }`}
                >
                  #{tg.name}
                </button>
              );
            })}
          </div>

          {/* Lado derecho: botón unificado Filtros (abre el modal completo de filtros) */}
          <div className="flex items-center gap-1.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setIsAssistantOpen(true)}
              aria-expanded={isAssistantOpen}
              className={`group flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-extrabold transition-all duration-200 active:scale-95 cursor-pointer border ${isAssistantOpen || activeFiltersCount > 0
                ? "bg-orange-600 border-orange-600 text-white shadow-sm shadow-orange-600/25"
                : "bg-orange-50 dark:bg-orange-950/50 border-orange-200/90 dark:border-orange-800/70 text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/80"
                }`}
            >
              <span
                className={`material-symbols-outlined text-sm leading-none transition-transform duration-300 ${isAssistantOpen ? "rotate-90" : "group-hover:rotate-12"
                  }`}
              >
                tune
              </span>
              <span>{t("places.all_filters")}</span>
              {activeFiltersCount > 0 && (
                <span
                  key={activeFiltersCount}
                  className="min-w-[16px] h-[16px] px-1 rounded-full bg-white text-orange-700 text-[10px] font-black inline-flex items-center justify-center leading-none gm-pop"
                >
                  {activeFiltersCount}
                </span>
              )}
            </button>

            {activeListFilter && (
              <button
                type="button"
                onClick={() => {
                  setActiveListFilter(null);
                  setCurrentPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-300/80 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-[11px] font-bold transition cursor-pointer active:scale-95"
                title={t("places.clear_filter")}
              >
                <span className="material-symbols-outlined text-xs leading-none text-orange-600 dark:text-orange-400">
                  {activeListFilter.icon || "bookmark"}
                </span>
                <span className="max-w-[140px] truncate">{activeListFilter.name}</span>
                <span className="text-amber-700/70 dark:text-amber-300/70">✕</span>
              </button>
            )}

            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                title={t("places.reset_filters")}
                aria-label={t("places.reset_filters")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full font-bold transition active:scale-95 cursor-pointer bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-950/80 border border-rose-200/80 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 gm-popover-in"
              >
                <span className="material-symbols-outlined text-sm leading-none">filter_alt_off</span>
                <span>{t("places.clear_filter")}</span>
              </button>
            )}
          </div>
        </div>
        )}
      </section>

      {/* =========================================================================
          LAYOUT RESPONSIVE SPLIT-VIEW (Desktop 2 columnas, Móvil Mapa + Sheet o Lista completa)
         ========================================================================= */}
      <div className="flex flex-col lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start pt-0 lg:pt-2">
        {/* Columna Mapa: oculta cuando no hay sitios o si el usuario oculta el mapa en desktop */}
        {placesData.length > 0 && (
        <div
          className={`w-full lg:col-span-7 ${
            layoutMode === "grid" ? "2xl:col-span-6" : "xl:col-span-7"
          } lg:order-2 ${hideDesktopMap ? "lg:hidden" : ""} ${
            activeMobileView === "list" ? "hidden lg:block" : "block order-1"
          }`}
        >
          <div className="lg:sticky lg:top-4 space-y-2 pb-0">
            <div className="rounded-3xl overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-lg lg:shadow-xl dark:shadow-2xl">
              <MapContainerWrapper
                places={filteredPlaces}
                selectedPlaceId={selectedPlaceId}
                focusedMapTarget={focusedMapTarget}
                hoveredPlaceId={hoveredPlaceId}
                onSelectPlace={handleSelectPlaceFromMap}
                userLocation={userLocation}
                radiusKm={radiusKm}
                occasionMap={occasionMap}
                routePoints={activeListRoutePoints}
                isFiltered={isFiltered}
                onSearchInBounds={(b) => {
                  setMapBoundsFilter(b);
                  setCurrentPage(1);
                }}
                hasBoundsFilter={Boolean(mapBoundsFilter)}
                onClearBoundsFilter={() => {
                  setMapBoundsFilter(null);
                  setCurrentPage(1);
                }}
                customPoint={customMapPoint}
                onPickPoint={(pt) => {
                  setCustomMapPoint(pt);
                  setCurrentPage(1);
                  if (pt) {
                    setSortBy("distance");
                  } else if (!userLocation) {
                    setRadiusKm(null);
                    setSortBy((prev) => (prev === "distance" ? "recent" : prev));
                  }
                }}
                className="w-full h-[44vh] min-h-[300px] sm:h-[460px] lg:h-[calc(100vh-12rem)] lg:min-h-[380px]"
              />
            </div>
            {customMapPoint && (
              <ExplorerCustomPointBar
                customMapPoint={customMapPoint}
                radiusKm={radiusKm}
                onSelectRadius={(r) => {
                  setRadiusKm(r);
                  setCurrentPage(1);
                }}
                onClear={() => {
                  setCustomMapPoint(null);
                  if (!userLocation) {
                    setRadiusKm(null);
                    setSortBy((prev) => (prev === "distance" ? "recent" : prev));
                  }
                }}
              />
            )}
          </div>
        </div>
        )}

        {/* Columna Lista de Tarjetas: en desktop siempre visible; en móvil Bottom Sheet bajo el mapa o lista completa */}
        <div
          id="places-list-top"
          className={`flex flex-col gap-3.5 ${
            hideDesktopMap || placesData.length === 0
              ? "lg:col-span-12"
              : `lg:col-span-5 ${layoutMode === "grid" ? "2xl:col-span-6" : "xl:col-span-5"}`
          } lg:order-1 order-2 w-full ${activeMobileView === "map" && placesData.length > 0
            ? `${customMapPoint ? "mt-2" : "-mt-5"} relative z-[450] rounded-t-[28px] rounded-b-2xl bg-white dark:bg-slate-950 border-t border-slate-200/80 dark:border-slate-800 shadow-[0_-10px_28px_rgba(15,23,42,0.10)] px-3 pt-3 pb-4 lg:mt-0 lg:z-auto lg:rounded-none lg:bg-transparent lg:dark:bg-transparent lg:border-0 lg:shadow-none lg:p-0`
            : "pb-4 lg:pb-0"
            }`}
        >
          {/* Tirador superior y cabecera compacta del Bottom Sheet en móvil */}
          {activeMobileView === "map" && placesData.length > 0 && (
            <div className="lg:hidden space-y-2 pb-0">
              <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto" />
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      key={`mob-count-${filteredPlaces.length}`}
                      className="text-xs font-extrabold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 gm-pop"
                    >
                      {filteredPlaces.length}{" "}
                      {filteredPlaces.length === 1 ? t("places.locale_single") : t("places.locales_count")}
                    </span>
                    {closedPlacesCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowClosedPlaces((prev) => !prev);
                          setCurrentPage(1);
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                          showClosedPlaces
                            ? "bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800/60 text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/60"
                            : "bg-slate-100/80 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:border-orange-300 hover:text-orange-600 dark:hover:text-orange-400"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[12px] leading-none">
                          {showClosedPlaces ? "visibility" : "visibility_off"}
                        </span>
                        <span>
                          {showClosedPlaces
                            ? t("places.hide_closed_count", { count: closedPlacesCount })
                            : t(closedPlacesCount === 1 ? "places.closed_hidden_single" : "places.closed_hidden_plural", { count: closedPlacesCount })}
                        </span>
                      </button>
                    )}
                    {totalPages > 1 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#ffddb8] dark:bg-amber-950/60 text-[#684000] dark:text-amber-300 text-[10px] font-bold whitespace-nowrap shrink-0">
                        {t("places.page_of", { current: currentPage, total: totalPages })}
                      </span>
                    )}
                    {quickNotes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsQuickNotesOpen(true)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/70 text-[10px] font-bold whitespace-nowrap shrink-0 hover:bg-amber-200/80 dark:hover:bg-amber-900/60 transition cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[12px] leading-none">sticky_note_2</span>
                        <span>{t("quick_notes.pill_count", { count: quickNotes.length })}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <div
                      role="group"
                      aria-label={t("places.view_list")}
                      className="inline-flex items-center p-0.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 shrink-0"
                    >
                      {(
                        [
                          { id: "list", icon: "view_agenda", label: t("places.view_list") },
                          { id: "grid", icon: "grid_view", label: t("places.view_grid") },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleChangeLayoutMode(opt.id)}
                          title={opt.label}
                          aria-label={opt.label}
                          aria-pressed={layoutMode === opt.id}
                          className={`inline-flex items-center justify-center w-7 h-7 p-1 rounded-full transition cursor-pointer ${
                            layoutMode === opt.id
                              ? "bg-orange-600 text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px] leading-none">
                            {opt.icon}
                          </span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleCompactView}
                      title={t("places.view_compact")}
                      aria-label={t("places.view_compact")}
                      aria-pressed={compactView}
                      className={`inline-flex items-center justify-center w-7 h-7 p-1 rounded-full border transition cursor-pointer shrink-0 ${
                        compactView
                          ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                          : "bg-[#f2f3ff] dark:bg-slate-800 border-slate-200/70 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px] leading-none">
                        density_small
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveMobileView("list")}
                      title={t("places.view_list")}
                      aria-label={t("places.view_list")}
                      className="inline-flex items-center justify-center w-7 h-7 p-1 rounded-full bg-orange-600 hover:bg-orange-700 text-white shadow-xs active:scale-95 transition cursor-pointer shrink-0"
                    >
                      <span className="material-symbols-outlined text-[15px] leading-none">
                        format_list_bulleted
                      </span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    <label className="relative inline-flex items-center gap-1 pl-2.5 pr-6 py-1 rounded-full bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                      <span className="material-symbols-outlined text-[13px] text-orange-600 leading-none">
                        sort
                      </span>
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                        className="gm-compact-select appearance-none bg-transparent focus:outline-none cursor-pointer text-[11px] leading-tight font-bold pr-1"
                        aria-label={t("places.sort_by")}
                      >
                        <option value="recent">{t("places.sort_recent")}</option>
                        <option value="for_you">{t("places.sort_for_you")}</option>
                        {(userLocation || customMapPoint) && <option value="distance">{t("places.sort_distance")}</option>}
                        <option value="rating">{t("places.sort_rating")}</option>
                        <option value="name">{t("places.sort_alphabetical")}</option>
                        <option value="price_asc">{t("places.sort_price_asc")}</option>
                        <option value="price_desc">{t("places.sort_price_desc")}</option>
                      </select>
                      <span className="pointer-events-none material-symbols-outlined text-[14px] text-slate-400 leading-none absolute right-1.5">
                        expand_more
                      </span>
                    </label>
                    {sortBy === "for_you" && (
                      <HelpTip text={t("help.tip_for_you")} align="right" />
                    )}
                    {activeListFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveListFilter(null);
                          setCurrentPage(1);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-[10.5px] font-bold shrink-0 cursor-pointer"
                        title={t("places.clear_filter")}
                      >
                        <span className="max-w-[90px] truncate">{activeListFilter.name}</span>
                        <span>✕</span>
                      </button>
                    )}
                    {activeFiltersCount > 0 && (
                      <button
                        type="button"
                        onClick={resetAllFilters}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200/70 dark:border-rose-800/60 text-[10.5px] font-bold shrink-0 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[12px] leading-none">filter_alt_off</span>
                        <span>({activeFiltersCount})</span>
                      </button>
                    )}
                  </div>

                  <label className="relative inline-flex items-center pl-2.5 pr-6 py-1 rounded-full bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                    <select
                      value={pageSize}
                      onChange={(e) => handleChangePageSize(Number(e.target.value))}
                      className="gm-compact-select appearance-none bg-transparent focus:outline-none cursor-pointer text-[11px] leading-tight font-bold pr-1"
                      aria-label={t("places.page_size")}
                    >
                      <option value={5}>5 {t("places.per_page")}</option>
                      <option value={10}>10 {t("places.per_page")}</option>
                      <option value={20}>20 {t("places.per_page")}</option>
                      <option value={50}>50 {t("places.per_page")}</option>
                      <option value={10000}>{t("places.all")}</option>
                    </select>
                    <span className="pointer-events-none material-symbols-outlined text-[14px] text-slate-400 leading-none absolute right-1.5">
                      expand_more
                    </span>
                  </label>
                </div>

                {false && filteredPlaces.length > 0 && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <div
                      className="h-[3px] flex-1 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full bg-gradient-to-r from-orange-500 to-emerald-500 transition-all duration-300"
                        style={{ width: `${visitedFilteredPct}%` }}
                      />
                    </div>
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                      <span className="material-symbols-outlined text-[11px] leading-none">
                        check_circle
                      </span>
                      <span>
                        {t("places.visited_progress", {
                          visited: visitedFilteredCount,
                          total: filteredPlaces.length,
                          pct: visitedFilteredPct,
                        })}
                      </span>
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
          {filteredPlaces.length === 0 ? (
            placesData.length === 0 ? (
              <div className="p-7 sm:p-10 text-center rounded-3xl border border-dashed border-orange-300/80 dark:border-orange-800/60 bg-white/85 dark:bg-slate-900/40 backdrop-blur-xs gm-list-item-in space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center mx-auto">
                  <span className="material-symbols-outlined text-2xl leading-none">explore</span>
                </div>
                <div className="space-y-1.5 max-w-sm mx-auto">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                    {isLocal && onSeedDemoPlaces ? t("help.empty_local_title") : t("help.empty_space_title")}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isLocal && onSeedDemoPlaces ? t("help.empty_local_desc") : t("help.empty_space_desc")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Link
                    href="/new"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-sm transition active:scale-95"
                  >
                    <span className="material-symbols-outlined text-base leading-none">add_location_alt</span>
                    <span>
                      {isLocal && onSeedDemoPlaces ? t("help.empty_local_add") : t("help.empty_space_add")}
                    </span>
                  </Link>
                  {isLocal && onSeedDemoPlaces ? (
                    <button
                      type="button"
                      onClick={onSeedDemoPlaces}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs border border-slate-200/70 dark:border-slate-700 transition cursor-pointer active:scale-95"
                    >
                      <span className="material-symbols-outlined text-base leading-none">auto_awesome</span>
                      <span>{t("help.empty_local_seed")}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsExportImportOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#f2f3ff] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs border border-slate-200/70 dark:border-slate-700 transition cursor-pointer active:scale-95"
                    >
                      <span className="material-symbols-outlined text-base leading-none">upload_file</span>
                      <span>{t("help.empty_space_import")}</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                  {isLocal && onSeedDemoPlaces ? t("help.empty_local_hint") : t("help.empty_space_switch_hint")}
                </p>
              </div>
            ) : (
            <div className="p-8 sm:p-10 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/70 dark:bg-slate-900/30 backdrop-blur-xs gm-list-item-in">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center mx-auto mb-3">
                <span className="material-symbols-outlined text-2xl leading-none">search_off</span>
              </div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-1">
                {t("places.no_results")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 max-w-xs mx-auto">
                {t("places.no_results_hint")}
              </p>

              {/* Chips clicables para quitar solo un filtro activo */}
              {activeFiltersCount > 0 && (
                <div className="mb-4 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-400">
                    {t("places.active_filters_remove_hint")}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {activeListFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveListFilter(null);
                          setCurrentPage(1);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-300/80 dark:border-amber-700/60 text-[11px] font-bold hover:bg-amber-100 transition active:scale-95 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-xs leading-none text-orange-600 dark:text-orange-400">
                          {activeListFilter.icon || "bookmark"}
                        </span>
                        <span>{activeListFilter.name}</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    )}
                    {textSearch.trim() && (
                      <button
                        type="button"
                        onClick={() => setTextSearch("")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>«{textSearch.trim()}»</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    )}
                    {experienceFilter !== "all" && (
                      <button
                        type="button"
                        onClick={() => setExperienceFilter("all")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>
                          {experienceFilter === "favorite"
                            ? t("places.favorites")
                            : experienceFilter === "visited_by_me"
                              ? t("places.visited")
                              : experienceFilter === "pending"
                                ? t("places.want_to_go")
                                : t("places.unexplored")}
                        </span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    )}
                    {onlyFavorites && (
                      <button
                        type="button"
                        onClick={() => setOnlyFavorites(false)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/60 text-[11px] font-bold hover:bg-amber-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>{t("places.favorites")}</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    )}
                    {onlyPending && (
                      <button
                        type="button"
                        onClick={() => setOnlyPending(false)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>{t("places.want_to_go")}</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    )}
                    {selectedCountries.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleCountry(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>{c}</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    ))}
                    {selectedCities.map((city) => (
                      <button
                        key={city}
                        type="button"
                        onClick={() => toggleCity(city)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>{city}</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    ))}
                    {selectedTowns.map((tw) => (
                      <button
                        key={tw}
                        type="button"
                        onClick={() => toggleTown(tw)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>{tw}</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    ))}
                    {minRating !== null && (
                      <button
                        type="button"
                        onClick={() => setMinRating(null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 text-[11px] font-bold hover:bg-amber-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>★ {minRating}+</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    )}
                    {minComments !== null && (
                      <button
                        type="button"
                        onClick={() => setMinComments(null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/60 text-[11px] font-bold hover:bg-sky-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>💬 {minComments}+</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    )}
                    {selectedFriendIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedFriendIds([])}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition active:scale-95 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-xs leading-none">diversity_3</span>
                        <span>
                          {t("friends_filter.chip_label", { count: selectedFriendIds.length })}
                        </span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    )}
                    {selectedPrices.map((pr) => (
                      <button
                        key={pr}
                        type="button"
                        onClick={() => togglePrice(pr)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>{pr}</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    ))}
                    {selectedOccasions.map((occId) => (
                      <button
                        key={occId}
                        type="button"
                        onClick={() => toggleOccasion(occId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>{occasionMap[occId]?.name || occId}</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    ))}
                    {selectedTags.map((tg) => (
                      <button
                        key={tg}
                        type="button"
                        onClick={() => toggleTag(tg)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/60 text-[11px] font-bold hover:bg-orange-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>#{tg}</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    ))}
                    {userLocation && (
                      <button
                        type="button"
                        onClick={handleDisableLocation}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 text-[11px] font-bold hover:bg-blue-100 transition active:scale-95 cursor-pointer"
                      >
                        <span>{t("places.location_active")}</span>
                        <span className="material-symbols-outlined text-xs leading-none">close</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={resetAllFilters}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 transition active:scale-95 cursor-pointer"
              >
                {t("places.reset_filters")}
              </button>
            </div>
            )
          ) : (
            <div
              ref={listScrollRef}
              className={`space-y-3 ${
                hideDesktopMap ? "" : "lg:max-h-[calc(100vh-12rem+2px)] lg:min-h-[382px] lg:overflow-y-auto lg:pr-1"
              } no-scrollbar pb-2 lg:pb-0`}
            >
              <div
                className={`${
                  activeMobileView === "map" ? "hidden lg:block" : "block"
                } lg:sticky lg:top-0 lg:z-20 lg:bg-[#faf8ff] dark:lg:bg-[#0b1120] lg:py-2 lg:px-1.5 lg:rounded-b-xl lg:border-b lg:border-slate-200/60 dark:lg:border-slate-800/60`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 font-medium px-1 lg:px-0 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                    <span
                      key={`desk-count-${filteredPlaces.length}`}
                      className="font-extrabold text-orange-600 text-sm whitespace-nowrap gm-pop"
                    >
                      {filteredPlaces.length} {filteredPlaces.length === 1 ? t("places.locale_single") : t("places.locales_count")}
                    </span>
                    {closedPlacesCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowClosedPlaces((prev) => !prev);
                          setCurrentPage(1);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                          showClosedPlaces
                            ? "bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800/60 text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/60"
                            : "bg-slate-100/80 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:border-orange-300 hover:text-orange-600 dark:hover:text-orange-400"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[13px] leading-none">
                          {showClosedPlaces ? "visibility" : "visibility_off"}
                        </span>
                        <span>
                          {showClosedPlaces
                            ? t("places.hide_closed_count", { count: closedPlacesCount })
                            : t(closedPlacesCount === 1 ? "places.closed_hidden_single" : "places.closed_hidden_plural", { count: closedPlacesCount })}
                        </span>
                      </button>
                    )}
                    {totalPages > 1 && (
                      <>
                        <span className="text-slate-300 dark:text-slate-700">•</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#ffddb8] dark:bg-amber-950/60 text-[#684000] dark:text-amber-300 text-[11px] font-bold shadow-2xs whitespace-nowrap">
                          {t("places.page_of", { current: currentPage, total: totalPages })}
                        </span>
                      </>
                    )}
                    {quickNotes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsQuickNotesOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/70 text-[11px] font-bold whitespace-nowrap shrink-0 hover:bg-amber-200/80 dark:hover:bg-amber-900/60 transition cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-xs leading-none">sticky_note_2</span>
                        <span>{t("quick_notes.pill_count", { count: quickNotes.length })}</span>
                      </button>
                    )}
                  </div>

                <div className="flex items-center gap-1.5 flex-wrap justify-end shrink-0 max-w-full">
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <CustomSelect
                      value={sortBy}
                      onChange={(val) => setSortBy(val as typeof sortBy)}
                      ariaLabel={t("places.sort_by")}
                      align="right"
                      buttonClassName="!py-1.5 !px-2.5 !text-[11px]"
                      options={[
                        {
                          value: "recent",
                          label: t("places.sort_recent"),
                          icon: (
                            <span className="material-symbols-outlined text-[15px] text-orange-600 dark:text-orange-400 leading-none">
                              schedule
                            </span>
                          ),
                        },
                        {
                          value: "for_you",
                          label: t("places.sort_for_you"),
                          icon: (
                            <span className="material-symbols-outlined text-[15px] text-indigo-600 dark:text-indigo-400 leading-none">
                              auto_awesome
                            </span>
                          ),
                        },
                        ...(userLocation || customMapPoint
                          ? [
                            {
                              value: "distance" as const,
                              label: t("places.sort_distance"),
                              icon: (
                                <span className="material-symbols-outlined text-[15px] text-blue-600 dark:text-blue-400 leading-none">
                                  near_me
                                </span>
                              ),
                            },
                          ]
                          : []),
                        {
                          value: "rating",
                          label: t("places.sort_rating"),
                          icon: (
                            <span className="material-symbols-outlined text-[15px] text-amber-500 leading-none">
                              star
                            </span>
                          ),
                        },
                        {
                          value: "name",
                          label: t("places.sort_alphabetical"),
                          icon: (
                            <span className="material-symbols-outlined text-[15px] text-slate-500 dark:text-slate-400 leading-none">
                              sort_by_alpha
                            </span>
                          ),
                        },
                        {
                          value: "price_asc",
                          label: t("places.sort_price_asc"),
                          icon: (
                            <span className="material-symbols-outlined text-[15px] text-emerald-600 dark:text-emerald-400 leading-none">
                              savings
                            </span>
                          ),
                        },
                        {
                          value: "price_desc",
                          label: t("places.sort_price_desc"),
                          icon: (
                            <span className="material-symbols-outlined text-[15px] text-purple-600 dark:text-purple-400 leading-none">
                              diamond
                            </span>
                          ),
                        },
                      ] as Array<CustomSelectOption<typeof sortBy>>}
                    />
                    {sortBy === "for_you" && (
                      <HelpTip text={t("help.tip_for_you")} align="right" />
                    )}
                  </div>

                  {filteredPlaces.length > 5 && (
                    <CustomSelect
                      value={String(pageSize)}
                      onChange={(val) => handleChangePageSize(Number(val))}
                      ariaLabel={t("places.page_size")}
                      align="right"
                      buttonClassName="!py-1.5 !px-2.5 !text-[11px]"
                      options={[
                        { value: "5", label: `5 ${t("places.per_page")}` },
                        { value: "10", label: `10 ${t("places.per_page")}` },
                        { value: "20", label: `20 ${t("places.per_page")}` },
                        { value: "50", label: `50 ${t("places.per_page")}` },
                        { value: "10000", label: t("places.all") },
                      ]}
                    />
                  )}

                  <div
                    role="group"
                    aria-label={t("places.view_list")}
                    className="inline-flex items-center p-0.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 shrink-0"
                  >
                    {(
                      [
                        { id: "list", icon: "view_agenda", label: t("places.view_list") },
                        { id: "grid", icon: "grid_view", label: t("places.view_grid") },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleChangeLayoutMode(opt.id)}
                        title={opt.label}
                        aria-label={opt.label}
                        aria-pressed={layoutMode === opt.id}
                        className={`inline-flex items-center justify-center p-1.5 rounded-full transition cursor-pointer ${
                          layoutMode === opt.id
                            ? "bg-orange-600 text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px] leading-none">
                          {opt.icon}
                        </span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleCompactView}
                    title={t("places.view_compact")}
                    aria-label={t("places.view_compact")}
                    aria-pressed={compactView}
                    className={`inline-flex items-center justify-center p-1.5 rounded-full border transition cursor-pointer shrink-0 ${
                      compactView
                        ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                        : "bg-[#f2f3ff] dark:bg-slate-800 border-slate-200/70 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px] leading-none">
                      density_small
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMobileView("map")}
                    title={t("places.view_map")}
                    aria-label={t("places.view_map")}
                    className="lg:hidden inline-flex items-center justify-center w-7 h-7 p-1 rounded-full bg-orange-600 hover:bg-orange-700 text-white shadow-xs active:scale-95 transition cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[15px] leading-none">
                      map
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleDesktopMap}
                    title={hideDesktopMap ? t("places.show_map") : t("places.hide_map")}
                    aria-label={hideDesktopMap ? t("places.show_map") : t("places.hide_map")}
                    aria-pressed={!hideDesktopMap}
                    className={`hidden lg:inline-flex items-center justify-center p-1.5 rounded-full border transition cursor-pointer shrink-0 ${
                      hideDesktopMap
                        ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                        : "bg-[#f2f3ff] dark:bg-slate-800 border-slate-200/70 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px] leading-none">
                      {hideDesktopMap ? "map" : "right_panel_close"}
                    </span>
                  </button>
                </div>
                </div>
              </div>

              {sortBy === "for_you" && (
                <ExplorerForYouBanner
                  hasSignals={tasteProfile.hasSignals}
                  topOccasionIds={tasteSummary.topOccasionIds}
                  topTags={tasteSummary.topTags}
                  topPrice={tasteSummary.topPrice}
                  occasionMap={occasionMap}
                />
              )}

              {/* Tarjetas paginadas con entrada escalonada sutil (Lista / Grid + Compacto) */}
              <div
                className={
                  layoutMode === "grid"
                    ? hideDesktopMap
                      ? compactView
                        ? "grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-1.5 sm:gap-2 items-stretch"
                        : "grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-2.5 items-stretch"
                      : compactView
                      ? "grid grid-cols-2 2xl:grid-cols-3 gap-1.5 sm:gap-2 items-stretch"
                      : "grid grid-cols-2 gap-2 sm:gap-2.5 items-stretch"
                    : compactView
                    ? "space-y-2"
                    : "space-y-3.5"
                }
              >
                {paginatedPlaces.map((place, idx) => {
                  const cardCityKey = resolveFilterCity(place.city, place.address, place.country);
                  return (
                  <div
                    key={place.id}
                    className={`gm-list-item-in ${layoutMode === "grid" ? "h-full" : ""}`}
                    style={{ animationDelay: `${Math.min(idx, 5) * 28}ms` }}
                  >
                    <PlaceCard
                      place={place}
                      currentUserId={currentUserId}
                      isAdmin={isAdmin}
                      isSpaceAdmin={isSpaceAdmin}
                      availableSpaces={availableSpaces}
                      showSpaceBadge={workspaceMode === "all"}
                      occasionMap={occasionMap}
                      occasionsList={occasionsList}
                      availableTags={availableTagNames}
                      onSelectPlaceId={handleSelectOnMap}
                      onHoverPlaceId={handleHoverPlaceId}
                      filterCityKey={cardCityKey}
                      isCityFiltered={selectedCities.includes(cardCityKey)}
                      activeOccasions={selectedOccasions}
                      activeTags={selectedTags}
                      onFilterOccasion={handleFilterOccasionFromCard}
                      onFilterTag={handleFilterTagFromCard}
                      onFilterCity={handleFilterCityFromCard}
                      isCompared={compareIds.includes(place.id)}
                      onToggleCompareId={toggleComparePlace}
                      onPersonalUpdate={handlePersonalUpdate}
                      onFindNearby={handleFindNearbyPlace}
                      isSelected={selectedPlaceId === place.id}
                      compact={compactView}
                      gridMode={layoutMode === "grid"}
                    />
                  </div>
                  );
                })}
              </div>

              {/* Barra de Paginación Moderna estilo Stitch */}
              {(totalPages > 1 || filteredPlaces.length > 5) && (
                <ExplorerPagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={handlePageChange}
                />
              )}
            </div>
          )}
        </div>

        {/* Fin layout */}
      </div>

      {/* Barra flotante del Comparador de Establecimientos (hasta 3 sitios) */}
      {compareIds.length > 0 && !(selectedPlace && activeMobileView === "map") && (
        <ExplorerCompareBar
          count={compareIds.length}
          onOpenCompare={() => setIsCompareOpen(true)}
          onClear={() => setCompareIds([])}
        />
      )}

      <ExplorerModals
        placesData={placesData}
        filteredPlaces={filteredPlaces}
        occasionsList={occasionsList}
        occasionMap={occasionMap}
        workspaceMode={workspaceMode}
        isAdmin={isAdmin}
        canUsePolls={canUsePolls}
        selectedCities={selectedCities}
        activeFilterCriteria={{
          textSearch,
          selectedCountries,
          selectedCities,
          selectedTowns,
          selectedOccasions,
          selectedTags,
          selectedPrices,
        }}
        quickNotes={quickNotes}
        isQuickNotesOpen={isQuickNotesOpen}
        isRandomModalOpen={isRandomModalOpen}
        isExportImportOpen={isExportImportOpen}
        isBulkAddListOpen={isBulkAddListOpen}
        isCompareOpen={isCompareOpen}
        compareIds={compareIds}
        isPollsOpen={isPollsOpen}
        initialPollId={initialPollId}
        pollPreselectedIds={pollPreselectedIds}
        isCommandPaletteOpen={isCommandPaletteOpen}
        onCloseQuickNotes={() => setIsQuickNotesOpen(false)}
        onQuickNotesChange={setQuickNotes}
        onCompleteQuickNote={(note, aiSuggestion) => {
          setIsQuickNotesOpen(false);
          const parsed = parseQuickNoteForForm(note.text);
          const params = new URLSearchParams({
            title: aiSuggestion?.title || parsed.title,
            notes: aiSuggestion?.notes || parsed.notes,
            draftId: note.id,
          });
          if (aiSuggestion?.city) params.set("city", aiSuggestion.city);
          if (aiSuggestion?.priceLevel) params.set("price", String(aiSuggestion.priceLevel));
          if (aiSuggestion?.tags?.length) params.set("tags", aiSuggestion.tags.join(","));
          router.push(`/new?${params.toString()}`);
        }}
        onCloseRandom={() => setIsRandomModalOpen(false)}
        onCloseExportImport={() => setIsExportImportOpen(false)}
        onCloseBulkAddList={() => setIsBulkAddListOpen(false)}
        onCloseCompare={() => setIsCompareOpen(false)}
        onRemoveComparePlace={(id) => toggleComparePlace(id)}
        onClearCompareAll={() => {
          setCompareIds([]);
          setIsCompareOpen(false);
        }}
        onClosePolls={() => setIsPollsOpen(false)}
        onOpenPollsCountChange={setOpenPollsCount}
        onSendToPoll={(ids) => {
          setIsRandomModalOpen(false);
          setIsCompareOpen(false);
          setInitialPollId(null);
          setPollPreselectedIds(ids);
          setIsPollsOpen(true);
        }}
        onCloseCommandPalette={() => setIsCommandPaletteOpen(false)}
        onSelectOnMap={handleSelectOnMap}
        onSelectInList={handleSelectInList}
        onOpenRandom={() => setIsRandomModalOpen(true)}
        onOpenAssistant={() => setIsAssistantOpen(true)}
        onOpenExportImport={() => setIsExportImportOpen(true)}
      />

      {isAssistantOpen && (
        <DecisionAssistantModal
          isOpen={isAssistantOpen}
          onClose={() => setIsAssistantOpen(false)}
          occasions={occasionsList}
          selectedOccasions={selectedOccasions}
          onSelectOccasions={(occs) => setSelectedOccasions(occs)}
          tags={sortedTags}
          selectedTags={selectedTags}
          onSelectTags={(tgs) => setSelectedTags(tgs)}
          dishes={dishesList}
          selectedDishes={selectedDishes}
          onSelectDishes={(ds) => {
            setSelectedDishes(ds);
            setCurrentPage(1);
          }}
          onlyWithDishes={onlyWithDishes}
          withDishesCount={withDishesCount}
          onToggleWithDishes={(val) => {
            setOnlyWithDishes(val);
            if (!val) setSelectedDishes([]);
            setCurrentPage(1);
          }}
          selectedPrice={selectedPrices[0] || null}
          onSelectPrice={(p) => setSelectedPrices(p ? [p] : [])}
          experienceFilter={experienceFilter}
          onSelectExperience={(exp) => setExperienceFilter(exp)}
          onlyFavorites={onlyFavorites}
          onToggleFavorites={(val) => {
            setOnlyFavorites(val);
            setCurrentPage(1);
          }}
          onlyPending={onlyPending}
          onTogglePending={(val) => {
            setOnlyPending(val);
            setCurrentPage(1);
          }}
          nearMeActive={userLocation !== null}
          onToggleNearMe={() => {
            if (userLocation) handleDisableLocation();
            else handleRequestLocation();
          }}
          radiusKm={radiusKm || 10}
          onChangeRadius={(km) => setRadiusKm(km)}
          countries={countryOptions}
          selectedCountries={selectedCountries}
          onSelectCountries={(vals) => {
            setSelectedCountries(vals);
            setSelectedCities([]);
            setSelectedTowns([]);
          }}
          cities={cityOptions}
          selectedCities={selectedCities}
          onSelectCities={(vals) => {
            setSelectedCities(vals);
            setSelectedTowns([]);
          }}
          towns={townOptions}
          selectedTowns={selectedTowns}
          onSelectTowns={(vals) => setSelectedTowns(vals)}
          minRating={minRating}
          onSelectMinRating={(val) => setMinRating(val)}
          minComments={minComments}
          onSelectMinComments={(val) => {
            setMinComments(val);
            setCurrentPage(1);
          }}
          friendOptions={friendSelectOptions}
          selectedFriendIds={selectedFriendIds}
          onSelectFriends={setSelectedFriendIds}
          friendsFilterMode={friendsFilterMode}
          onChangeFriendsFilterMode={setFriendsFilterMode}
          includeMeWithFriends={includeMeWithFriends}
          onToggleIncludeMeWithFriends={setIncludeMeWithFriends}
          onlyAddedByMe={onlyAddedByMe}
          onToggleAddedByMe={setOnlyAddedByMe}
          onlyGroupUntried={onlyGroupUntried}
          onToggleGroupUntried={workspaceMode !== "personal" ? setOnlyGroupUntried : undefined}
          onlyGroupGems={onlyGroupGems}
          groupGemsCount={groupGemsCount}
          onToggleGroupGems={workspaceMode !== "personal" ? setOnlyGroupGems : undefined}
          spaces={workspaceMode === "all" ? availableSpaces : []}
          selectedSpaceIds={selectedSpaceFilterIds}
          onToggleSpace={(sid) =>
            setSelectedSpaceFilterIds((prev) =>
              prev.includes(sid) ? prev.filter((id) => id !== sid) : [...prev, sid]
            )
          }
          showClosedPlaces={showClosedPlaces}
          closedPlacesCount={closedPlacesCount}
          onToggleShowClosed={setShowClosedPlaces}
          activeListFilter={activeListFilter}
          onSelectListFilter={(list) => {
            setActiveListFilter(list);
            setCurrentPage(1);
          }}
          matchingCount={filteredPlaces.length}
          onReset={resetAllFilters}
        />
      )}

      {/* Opción 7: Tarjeta flotante inferior en móvil con sitio seleccionado en el mapa */}
      {selectedPlace && activeMobileView === "map" && (
        <ExplorerMobileMapCard
          selectedPlace={selectedPlace}
          onClose={() => setSelectedPlaceId(null)}
          onViewDetails={(placeId) => {
            const placeIndex = filteredPlaces.findIndex((p) => p.id === placeId);
            if (placeIndex !== -1) {
              const targetPage = Math.floor(placeIndex / pageSize) + 1;
              if (targetPage !== currentPage) {
                setCurrentPage(targetPage);
              }
            }
            setActiveMobileView("list");
            const scrollToCard = () => {
              const el = document.getElementById(`place-card-${placeId}`);
              if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "center" });
              }
            };
            setTimeout(scrollToCard, 50);
            setTimeout(scrollToCard, 150);
            setTimeout(scrollToCard, 350);
          }}
        />
      )}

      {isAiFilterOpen && (
        <AiNaturalFilterModal
          availableCities={availableCities}
          availableTags={Array.from(new Set(initialPlaces.flatMap((p) => p.tags)))}
          onClose={() => setIsAiFilterOpen(false)}
          onApplyFilter={handleApplyAiNaturalFilter}
        />
      )}

      {/* Barra de navegación inferior fija móvil estilo Stitch */}
      <MobileBottomNav onExploreClick={() => setActiveMobileView("map")} />

      {/* Botón flotante para subir arriba: visible al hacer scroll en ventana o listado, salvo con ficha inferior abierta en móvil */}
      <ScrollToTop
        scrollContainerRef={listScrollRef}
        className={Boolean(selectedPlace) ? "hidden lg:flex" : "flex"}
      />
    </div>
  );
}
