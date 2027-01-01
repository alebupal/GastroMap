"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import {
  createPlaceAction,
  parseUrlAction,
  searchAddressAction,
  findPotentialDuplicatesAction,
  checkPlaceAcrossSpacesAction,
  type PotentialDuplicate,
  type CrossSpaceMatch,
  type DuplicateConflictInfo,
} from "@/lib/actions/places";
import { getAssignableAuthorsAction, type AssignableAuthorOption } from "@/lib/actions/users";
import { createQuickNoteAction } from "@/lib/actions/quick-notes";
import { enrichPlaceDraftWithAiAction, getAiStatusAction } from "@/lib/actions/ai";
import { TagInput } from "@/components/places/TagInput";
import { OccasionPicker } from "@/components/places/OccasionPicker";
import { LocationPicker } from "@/components/places/LocationPicker";
import type { Occasion } from "@/db/schema";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { formatCityCountry } from "@/lib/location";
import type { GeocodingResult } from "@/lib/geocoding";
import { isFoodResult } from "@/lib/photon";
import {
  buildGoogleMapsSearchUrl,
  readLastGeoBias,
  saveLastGeoBias,
  suggestOccasionIdsFromOsm,
  suggestTagsFromOsm,
} from "@/lib/osm-suggestions";
import {
  isSupportedMapInput,
  isAppleMapsUrl,
  parseRawCoordinates,
  extractFirstUrl,
} from "@/lib/maps";

const PRICE_OPTIONS = [
  { id: "???", hint: "Sin estimación" },
  { id: "€", hint: "< 20 €" },
  { id: "€€", hint: "20-30 €" },
  { id: "€€€", hint: "30-40 €" },
  { id: "€€€€", hint: "> 40 €" },
];

function normalizeInitialPriceRange(raw?: string): string {
  const clean = (raw || "").trim();
  if (clean === "1" || clean === "€") return "€";
  if (clean === "2" || clean === "€€") return "€€";
  if (clean === "3" || clean === "€€€") return "€€€";
  if (clean === "4" || clean === "€€€€") return "€€€€";
  return "???";
}

function parseInitialTags(raw?: string): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((t) => t.trim().replace(/^#/, "").toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 12);
}

interface NewPlaceFormProps {
  currentUserId: string;
  initialUrl?: string;
  initialTitle?: string;
  initialNotes?: string;
  initialDraftId?: string;
  initialCity?: string;
  initialPrice?: string;
  initialTags?: string;
  initialQuickMode?: boolean;
  initialQuickNoteText?: string;
  initialLat?: string;
  initialLng?: string;
  availableOccasions: Occasion[];
  popularTags?: string[];
  availableGroups?: Array<{ id: string; name: string; icon?: string }>;
  defaultTargetSpace?: string;
}

export function NewPlaceForm({
  currentUserId,
  initialUrl = "",
  initialTitle = "",
  initialNotes = "",
  initialDraftId = "",
  initialCity = "",
  initialPrice = "",
  initialTags = "",
  initialQuickMode = false,
  initialQuickNoteText = "",
  initialLat = "",
  initialLng = "",
  availableOccasions,
  popularTags = [],
  availableGroups = [],
  defaultTargetSpace = "personal",
}: NewPlaceFormProps) {
  const { t, locale } = useT();
  const { toast } = useToast();
  const [formMode, setFormMode] = useState<"full" | "quick">(
    initialQuickMode && !initialDraftId ? "quick" : "full"
  );
  const [quickNoteText, setQuickNoteText] = useState(initialQuickNoteText);
  const [savingQuickNote, setSavingQuickNote] = useState(false);
  const [quickNoteSavedCount, setQuickNoteSavedCount] = useState(0);
  const [url, setUrl] = useState(initialUrl);
  const [name, setName] = useState(initialTitle);
  const [address, setAddress] = useState("");
  const [city, setCity] = useState(initialCity);
  const [lat, setLat] = useState<string>(initialLat);
  const [lng, setLng] = useState<string>(initialLng);
  const [priceRange, setPriceRange] = useState(() => normalizeInitialPriceRange(initialPrice));
  const [notes, setNotes] = useState(initialNotes);
  const [selectedOccasions, setSelectedOccasions] = useState<string[]>(
    availableOccasions.length > 0 ? [availableOccasions[0].id] : []
  );
  const [selectedTags, setSelectedTags] = useState<string[]>(() => parseInitialTags(initialTags));
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiWebSearchEnabled, setAiWebSearchEnabled] = useState(false);
  const [enrichingAi, setEnrichingAi] = useState(false);
  const aiStatusRef = useRef<{ enabled: boolean; webSearchEnabled: boolean }>({
    enabled: false,
    webSearchEnabled: false,
  });
  const aiStatusPromiseRef = useRef<Promise<{ enabled: boolean; webSearchEnabled: boolean }> | null>(null);
  const [nameSuggestions, setNameSuggestions] = useState<GeocodingResult[]>([]);
  const [showNameSuggestions, setShowNameSuggestions] = useState(false);
  const [isSearchingName, setIsSearchingName] = useState(false);
  const nameSearchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRawPastedRef = useRef<string>("");
  const lastResolvedDescRef = useRef<string>("");
  const [targetSpace, setTargetSpace] = useState<string>(defaultTargetSpace ?? "personal");
  const [createdById, setCreatedById] = useState<string>(currentUserId);
  const [assignableAuthors, setAssignableAuthors] = useState<AssignableAuthorOption[]>([]);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [duplicates, setDuplicates] = useState<PotentialDuplicate[]>([]);
  const [dismissedDuplicates, setDismissedDuplicates] = useState(false);
  const [blockedDuplicates, setBlockedDuplicates] = useState<DuplicateConflictInfo[]>([]);
  const [crossSpaceMatches, setCrossSpaceMatches] = useState<CrossSpaceMatch[]>([]);
  const [dismissedCrossSpace, setDismissedCrossSpace] = useState(false);
  const [allowNonMapsUrl, setAllowNonMapsUrl] = useState(false);
  const [googlePlaceId, setGooglePlaceId] = useState("");
  const autoResolvedInitialRef = useRef(false);

  useEffect(() => {
    let active = true;
    const promise = getAiStatusAction()
      .then((status) => {
        const next = {
          enabled: Boolean(status.enabled),
          webSearchEnabled: Boolean(status.webSearchEnabled),
        };
        aiStatusRef.current = next;
        if (active) {
          setAiEnabled(next.enabled);
          setAiWebSearchEnabled(next.webSearchEnabled);
        }
        return next;
      })
      .catch(() => {
        const fallback = { enabled: false, webSearchEnabled: false };
        aiStatusRef.current = fallback;
        if (active) {
          setAiEnabled(false);
          setAiWebSearchEnabled(false);
        }
        return fallback;
      });
    aiStatusPromiseRef.current = promise;
    return () => {
      active = false;
    };
  }, []);
  const formRef = useRef<HTMLFormElement | null>(null);
  const duplicateBlockRef = useRef<HTMLDivElement | null>(null);
  const locationSectionRef = useRef<HTMLElement | null>(null);

  const isNonMapsUrl = Boolean(url.trim()) && !isSupportedMapInput(url);
  const hasUnresolvedNonMapsUrl = isNonMapsUrl && !allowNonMapsUrl;
  const activeGroupInfo = availableGroups.find((g) => g.id === targetSpace);

  // Avisar antes de cerrar o recargar si hay cambios sin guardar en el formulario
  useEffect(() => {
    const hasUnsaved =
      !submitting &&
      (name.trim().length > 0 || url.trim().length > 0 || notes.trim().length > 0);
    if (!hasUnsaved) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [name, url, notes, submitting]);

  // Cargar autores asignables según el espacio destino (solo devuelve lista si el usuario es superadmin o admin del grupo)
  useEffect(() => {
    let active = true;
    const groupIdParam = targetSpace && targetSpace !== "personal" ? targetSpace : null;
    getAssignableAuthorsAction(groupIdParam)
      .then((authors) => {
        if (!active) return;
        setAssignableAuthors(authors);
        if (authors.length > 0) {
          setCreatedById((prev) => (authors.some((a) => a.id === prev) ? prev : currentUserId));
        }
      })
      .catch(() => {
        if (active) setAssignableAuthors([]);
      });
    return () => {
      active = false;
    };
  }, [targetSpace, currentUserId]);

  const spaceSelectOptions = useMemo(
    () => [
      ...[...availableGroups]
        .sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }))
        .map((g) => ({
          value: g.id,
          label: g.name,
          icon: g.icon || "🍻",
          subtitle: t("spaces.group_destination_sub"),
        })),
      {
        value: "personal",
        label: t("spaces.personal_map"),
        icon: "🏠",
        subtitle: t("spaces.personal_subtitle"),
      },
    ],
    [availableGroups, t]
  );

  // Limpiar bloqueo de duplicado si el usuario modifica cualquier dato relevante o el espacio
  useEffect(() => {
    setBlockedDuplicates([]);
  }, [name, address, city, lat, lng, url, googlePlaceId, targetSpace]);

  // Detección automática en vivo de posibles establecimientos duplicados dentro del espacio destino
  useEffect(() => {
    const parsedLat = lat ? parseFloat(lat) : null;
    const parsedLng = lng ? parseFloat(lng) : null;
    const hasCoords =
      parsedLat !== null && !isNaN(parsedLat) && parsedLng !== null && !isNaN(parsedLng);

    if (name.trim().length < 3 && !hasCoords && !url.trim()) {
      setDuplicates([]);
      setCrossSpaceMatches([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const [found, cross] = await Promise.all([
          name.trim().length >= 3 || hasCoords || url.trim().length > 0
            ? findPotentialDuplicatesAction({
                name: name.trim(),
                address: address.trim() || null,
                city: city.trim() || null,
                googleMapsUrl: url.trim() || null,
                googlePlaceId: googlePlaceId.trim() || null,
                latitude: hasCoords ? parsedLat : null,
                longitude: hasCoords ? parsedLng : null,
                targetSpace,
              })
            : Promise.resolve([]),
          checkPlaceAcrossSpacesAction({
            name: name.trim(),
            latitude: hasCoords ? parsedLat : null,
            longitude: hasCoords ? parsedLng : null,
            googleMapsUrl: url.trim() || null,
            targetSpace,
          }),
        ]);
        setDuplicates(found);
        setDismissedDuplicates(false);
        setCrossSpaceMatches(cross.inOtherSpaces);
        setDismissedCrossSpace(false);
      } catch {
        // Silenciar error de comprobación no bloqueante
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [name, address, city, lat, lng, url, googlePlaceId, targetSpace]);

  function applyOsmPlaceResult(result: GeocodingResult, overrideName?: boolean) {
    const cleanName = result.name?.trim();
    if (overrideName && cleanName) {
      setName(cleanName);
    }
    if (result.road) {
      setAddress(result.road);
    }
    if (result.city) {
      setCity(formatCityCountry(result.city, result.country || "España"));
    }
    setLat(result.latitude.toString());
    setLng(result.longitude.toString());
    saveLastGeoBias({
      lat: result.latitude,
      lng: result.longitude,
      city: result.city,
    });

    if (!url.trim()) {
      setUrl(buildGoogleMapsSearchUrl(result));
      setAllowNonMapsUrl(false);
    }

    const osmTags = suggestTagsFromOsm(result, popularTags);
    if (osmTags.length > 0) {
      setSelectedTags((prev) => Array.from(new Set([...prev, ...osmTags])));
    }

    const osmOccs = suggestOccasionIdsFromOsm(
      result,
      availableOccasions.map((o) => ({ id: o.id, name: o.name }))
    );
    if (osmOccs.length > 0) {
      setSelectedOccasions(osmOccs);
    }
  }

  function handleNameInputChange(text: string) {
    setName(text);
    if (nameSearchTimeoutRef.current) clearTimeout(nameSearchTimeoutRef.current);
    const clean = text.trim();
    if (clean.length < 3) {
      setNameSuggestions([]);
      setShowNameSuggestions(false);
      setIsSearchingName(false);
      return;
    }
    setIsSearchingName(true);
    nameSearchTimeoutRef.current = setTimeout(async () => {
      try {
        const parsedLat = lat.trim() ? Number(lat) : NaN;
        const parsedLng = lng.trim() ? Number(lng) : NaN;
        const hasBias = Number.isFinite(parsedLat) && Number.isFinite(parsedLng);
        const lastBias = !hasBias ? readLastGeoBias() : null;
        const results = await searchAddressAction(clean, {
          lat: hasBias ? parsedLat : lastBias?.lat,
          lng: hasBias ? parsedLng : lastBias?.lng,
          city: city || lastBias?.city || undefined,
          limit: 6,
        });
        setNameSuggestions(results);
        setShowNameSuggestions(results.length > 0);
      } catch {
        setNameSuggestions([]);
      } finally {
        setIsSearchingName(false);
      }
    }, 300);
  }

  async function runAiEnrich(opts?: {
    overrideName?: string;
    overrideCity?: string;
    overrideDescription?: string;
    overridePastedText?: string;
    overridePrice?: string;
    overrideNotes?: string;
    overrideEnabled?: boolean;
    overrideWebSearch?: boolean;
    silentIfEmpty?: boolean;
  }) {
    const isEnabled = opts?.overrideEnabled ?? (aiEnabled || aiStatusRef.current.enabled);
    if (!isEnabled || enrichingAi) return;
    const useWebSearch = opts?.overrideWebSearch ?? (aiWebSearchEnabled || aiStatusRef.current.webSearchEnabled);
    const targetName = (opts?.overrideName ?? name).trim();
    const targetCity = (opts?.overrideCity ?? city).trim();
    const targetDesc = (opts?.overrideDescription ?? lastResolvedDescRef.current).trim();
    const targetPasted = (opts?.overridePastedText ?? lastRawPastedRef.current).trim();
    const targetNotes = opts?.overrideNotes ?? notes;
    const currentPrice = opts?.overridePrice ?? priceRange;
    const resolvedGroupId =
      targetSpace && targetSpace !== "personal"
        ? targetSpace.replace(/^group:/, "")
        : null;

    if (!targetName && !targetDesc && !targetPasted && !targetNotes.trim()) {
      if (!opts?.silentIfEmpty) toast(t("ai.enrich_error"), { kind: "error" });
      return;
    }

    setEnrichingAi(true);
    try {
      const res = await enrichPlaceDraftWithAiAction({
        name: targetName,
        city: targetCity || undefined,
        rawPastedText: targetPasted || targetNotes.trim() || undefined,
        description: targetDesc || undefined,
        existingTags: popularTags,
        availableOccasions: availableOccasions.map((o) => ({ id: o.id, name: o.name })),
        groupId: resolvedGroupId,
        useWebSearch,
        locale: locale === "en" ? "en" : "es",
      });
      if (res.error || !res.enrichment) {
        if (!opts?.silentIfEmpty) toast(res.error || t("ai.enrich_error"), { kind: "error" });
        return;
      }
      const info = res.enrichment;
      if (info.title && !targetName) {
        setName(info.title);
      }
      if (info.priceRange && currentPrice === "???") {
        setPriceRange(info.priceRange);
      }
      if (info.tags.length > 0) {
        setSelectedTags((prev) => Array.from(new Set([...prev, ...info.tags])));
      }
      if (info.occasionIds.length > 0) {
        setSelectedOccasions(info.occasionIds);
      }
      const dishesLine =
        info.dishes.length > 0 ? `${t("ai.enrich_dishes_prefix")}${info.dishes.join(", ")}` : "";
      const norm = (s: string) =>
        s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const validSummary =
        info.summaryNote && norm(info.summaryNote) !== norm(targetName)
          ? info.summaryNote
          : "";
      if (validSummary || dishesLine) {
        const currentNotesTrim = targetNotes.trim();
        const additions: string[] = [];
        if (validSummary && !currentNotesTrim.includes(validSummary)) {
          additions.push(validSummary);
        }
        if (dishesLine && !currentNotesTrim.toLowerCase().includes(info.dishes[0].toLowerCase())) {
          additions.push(dishesLine);
        }
        if (additions.length > 0) {
          if (!currentNotesTrim) {
            setNotes(additions.join("\n"));
          } else if (targetPasted) {
            setNotes(`${currentNotesTrim}\n${additions.join("\n")}`);
          } else if (targetDesc && currentNotesTrim === targetDesc) {
            setNotes(additions.join("\n"));
          } else {
            setNotes(`${currentNotesTrim}\n${additions.join("\n")}`);
          }
        }
      }
      toast(t("ai.enrich_done"), { kind: "success" });
    } catch {
      if (!opts?.silentIfEmpty) toast(t("ai.enrich_error"), { kind: "error" });
    } finally {
      setEnrichingAi(false);
    }
  }

  async function handleAutoResolve(rawUrl?: string, pastedFullText?: string) {
    const rawTarget = (rawUrl ?? url).trim();
    if (!rawTarget) return;
    const rawCoords = !/https?:\/\//i.test(rawTarget) ? parseRawCoordinates(rawTarget) : null;
    const target = rawCoords ? rawTarget : extractFirstUrl(rawTarget);
    const hasExtraContext = Boolean(
      pastedFullText && pastedFullText.replace(target, "").trim().length >= 4
    );
    if (hasExtraContext && pastedFullText) {
      lastRawPastedRef.current = pastedFullText;
    }
    const hasSearchQueryParam = /[?&]q=([^&]+)/i.test(target);
    if (
      !rawCoords &&
      /^https?:\/\/(www\.)?google\.[a-z.]+\/(search|url)\b/i.test(target) &&
      !/\/maps\b/i.test(target) &&
      !hasSearchQueryParam
    ) {
      toast(t("form.google_search_url_warning"), { kind: "info" });
      return;
    }
    const wasIndirectShare =
      Boolean(rawCoords) ||
      isAppleMapsUrl(target) ||
      /share\.google|google\.[a-z.]+\/search\b|g\.co\/kgs/i.test(target);
    setResolving(true);
    setError(null);
    let resolvedName = name;
    let resolvedCity = city;
    let resolvedPrice = priceRange;
    let resolvedDesc = "";
    let resolvedNotes = notes;
    try {
      const parsed = await parseUrlAction(target, targetSpace);
      const nextUrl = parsed.canonicalMapsUrl || parsed.resolvedUrl;
      if (parsed.quotaExceeded) {
        toast(t("form.places_api_quota_exceeded"), { kind: "info" });
      }
      if (!parsed.latitude && !parsed.name) {
        toast(t("form.import_nothing"), { kind: "info" });
      } else if (wasIndirectShare && parsed.canonicalMapsUrl) {
        toast(t("form.share_google_converted_toast"), { kind: "success" });
      } else {
        toast(t("form.import_ok"), { kind: "success" });
      }
      if (parsed.name && !name) {
        setName(parsed.name);
        resolvedName = parsed.name;
      }
      if (parsed.latitude) {
        setLat(parsed.latitude.toString());
      }
      if (parsed.longitude) {
        setLng(parsed.longitude.toString());
      }
      if (nextUrl) {
        setUrl(nextUrl);
      }
      if (parsed.googlePlaceId) {
        setGooglePlaceId(parsed.googlePlaceId);
      }
      if (parsed.priceRange && priceRange === "???") {
        setPriceRange(parsed.priceRange);
        resolvedPrice = parsed.priceRange;
      }
      if (parsed.description) {
        lastResolvedDescRef.current = parsed.description;
        resolvedDesc = parsed.description;
        if (!notes.trim()) {
          setNotes(parsed.description);
          resolvedNotes = parsed.description;
        }
      }
      if (parsed.suggestedOccasions && parsed.suggestedOccasions.length > 0) {
        const validIds = new Set(availableOccasions.map((o) => o.id));
        const matched = parsed.suggestedOccasions.filter((id) => validIds.has(id));
        if (matched.length > 0) {
          setSelectedOccasions(matched);
        }
      }
      if (parsed.address) {
        setAddress(parsed.address);
      } else if (parsed.locationDetails?.road) {
        setAddress(
          `${parsed.locationDetails.road}${
            parsed.locationDetails.postcode ? `, ${parsed.locationDetails.postcode}` : ""
          }`
        );
      }
      if (parsed.locationDetails?.city) {
        const formattedCity = formatCityCountry(
          parsed.locationDetails.city,
          parsed.locationDetails.country
        );
        setCity(formattedCity);
        resolvedCity = formattedCity;
      }
    } catch {
      toast(t("form.maps_parse_error"), { kind: "error" });
    } finally {
      setResolving(false);
    }

    const aiStatus = aiStatusPromiseRef.current
      ? await aiStatusPromiseRef.current
      : aiStatusRef.current;
    if (aiStatus.enabled && (hasExtraContext || resolvedName.trim() || resolvedDesc)) {
      void runAiEnrich({
        overrideName: resolvedName,
        overrideCity: resolvedCity,
        overrideDescription: resolvedDesc,
        overridePastedText: hasExtraContext ? pastedFullText : undefined,
        overridePrice: resolvedPrice,
        overrideNotes: resolvedNotes,
        overrideEnabled: aiStatus.enabled,
        overrideWebSearch: aiStatus.webSearchEnabled,
        silentIfEmpty: true,
      });
    }
  }

  useEffect(() => {
    if (autoResolvedInitialRef.current) return;
    if (!initialUrl || initialLat) return;
    const clean = extractFirstUrl(initialUrl);
    if (/^https?:\/\//i.test(clean) && isSupportedMapInput(clean)) {
      autoResolvedInitialRef.current = true;
      setUrl(clean);
      void handleAutoResolve(clean);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleOccasion(id: string) {
    if (selectedOccasions.includes(id)) {
      setSelectedOccasions(selectedOccasions.filter((occ) => occ !== id));
    } else {
      setSelectedOccasions([...selectedOccasions, id]);
    }
  }

  async function submitPlace(forceDuplicate: boolean, groupIntoPlaceId?: string) {
    if (!formRef.current) return;
    setSubmitting(true);
    setError(null);

    if (!lat || !lng || isNaN(parseFloat(lat)) || isNaN(parseFloat(lng))) {
      const msg = t("location.coords_required");
      setError(msg);
      toast(msg, { kind: "error" });
      locationSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      setSubmitting(false);
      return;
    }

    const formData = new FormData(formRef.current);
    if (groupIntoPlaceId) {
      formData.set("groupIntoPlaceId", groupIntoPlaceId);
    } else if (forceDuplicate) {
      formData.set("confirmDuplicate", "1");
    }

    try {
      const result = await createPlaceAction(formData);

      if (result?.duplicateBlocked) {
        setBlockedDuplicates(result.duplicates || []);
        setError(null);
        setSubmitting(false);
        setTimeout(() => {
          duplicateBlockRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 40);
        return;
      }

      if (result?.error) {
        setError(result.error);
        setSubmitting(false);
      }
    } catch (err) {
      const digest = (err as { digest?: string })?.digest;
      if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT")) {
        throw err;
      }
      setError(t("common.error"));
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await submitPlace(false);
  }

  async function handleSaveQuickNote(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clean = quickNoteText.trim();
    if (!clean || savingQuickNote) return;
    setSavingQuickNote(true);
    const groupIdParam = targetSpace && targetSpace !== "personal" ? targetSpace : null;
    const res = await createQuickNoteAction(clean, groupIdParam);
    setSavingQuickNote(false);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    setQuickNoteText("");
    setQuickNoteSavedCount((c) => c + 1);
    toast(t("quick_notes.saved_toast"), { kind: "success" });
  }

  if (formMode === "quick" && !initialDraftId) {
    return (
      <div className="space-y-4 text-left">
        <div className="inline-flex p-1 rounded-2xl bg-[#f2f3ff] dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setFormMode("full")}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
          >
            {t("quick_notes.mode_full")}
          </button>
          <button
            type="button"
            onClick={() => setFormMode("quick")}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500 text-white shadow-xs transition cursor-pointer"
          >
            {t("quick_notes.mode_quick")}
          </button>
        </div>

        <form
          onSubmit={handleSaveQuickNote}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/50 p-4 sm:p-6 shadow-xs space-y-4"
        >
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {t("quick_notes.capture_title")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t("quick_notes.capture_desc")}
            </p>
          </div>

          <textarea
            value={quickNoteText}
            onChange={(e) => setQuickNoteText(e.target.value)}
            rows={3}
            maxLength={500}
            autoFocus
            placeholder={t("quick_notes.placeholder")}
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 resize-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 underline underline-offset-2"
            >
              {quickNoteSavedCount > 0 ? t("quick_notes.back_to_map_saved") : t("quick_notes.back_to_map")}
            </Link>
            <button
              type="submit"
              disabled={savingQuickNote || !quickNoteText.trim()}
              className="inline-flex items-center gap-2 rounded-2xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-base leading-none">sticky_note_2</span>
              <span>{savingQuickNote ? "..." : t("quick_notes.save_btn")}</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-4 text-left">
      <input type="hidden" name="googlePlaceId" value={googlePlaceId} />
      <input type="hidden" name="draftId" value={initialDraftId} />

      {!initialDraftId && (
        <div className="inline-flex p-1 rounded-2xl bg-[#f2f3ff] dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setFormMode("full")}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-orange-600 text-white shadow-xs transition cursor-pointer"
          >
            {t("quick_notes.mode_full")}
          </button>
          <button
            type="button"
            onClick={() => setFormMode("quick")}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition cursor-pointer"
          >
            {t("quick_notes.mode_quick")}
          </button>
        </div>
      )}

      {initialDraftId && (
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
          <span className="material-symbols-outlined text-base text-amber-600 dark:text-amber-400 shrink-0 leading-none">
            sticky_note_2
          </span>
          <span>{t("quick_notes.completing_banner")}</span>
        </div>
      )}
      {/* Banner de espacio activo de destino */}
      <div
        className={`p-3 sm:px-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs ${
          !targetSpace
            ? "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/70 text-amber-900 dark:text-amber-200"
            : "bg-[#f2f3ff] dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200"
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="text-base leading-none shrink-0 mt-0.5">
            {!targetSpace ? "🌍" : activeGroupInfo ? activeGroupInfo.icon || "🍻" : "🏠"}
          </span>
          <div className="min-w-0 space-y-0.5">
            <span className="block font-bold">
              {!targetSpace
                ? t("form.select_space_required")
                : t("form.adding_to_space", {
                    space: activeGroupInfo ? activeGroupInfo.name : t("spaces.personal_map"),
                  })}
            </span>
            <p className="text-[11px] font-medium opacity-80 leading-snug">
              {!targetSpace
                ? t("spaces.choose_adding_hint")
                : activeGroupInfo
                ? t("spaces.group_adding_hint", { space: activeGroupInfo.name })
                : t("spaces.personal_adding_hint")}
            </p>
          </div>
        </div>

        <SearchableSelect
          value={targetSpace}
          onChange={setTargetSpace}
          options={spaceSelectOptions}
          placeholder={t("form.choose_space_placeholder")}
          searchPlaceholder={t("admin_places.search_space_placeholder")}
          ariaLabel={t("spaces.destination_space_title")}
          className="w-full sm:w-auto sm:min-w-[230px] shrink-0"
          buttonClassName="w-full sm:w-auto bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-orange-400"
        />
      </div>

      {initialLat && initialLng && (
        <div className="p-3 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-800 dark:text-indigo-200 text-xs font-semibold flex items-center gap-2">
          <span className="material-symbols-outlined text-base text-indigo-600 dark:text-indigo-400 shrink-0 leading-none">
            gps_fixed
          </span>
          <span>
            {t("form.prefilled_coords_banner", { lat: initialLat, lng: initialLng })}
          </span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
          <span className="material-symbols-outlined text-base shrink-0">error</span>
          <span>{error}</span>
        </div>
      )}

      {/* 1. Tarjeta: Autocompletar pegando enlace de Google Maps */}
      <section className="rounded-3xl bg-gradient-to-br from-orange-50/80 via-white to-white dark:from-orange-950/25 dark:via-slate-900 dark:to-slate-900 border border-orange-200/70 dark:border-orange-900/40 p-3.5 sm:p-5 shadow-xs space-y-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-xs sm:text-sm font-extrabold text-orange-800 dark:text-orange-300 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base text-orange-600 leading-none">
                auto_awesome
              </span>
              <span>{t("form.import_label")}</span>
            </label>
            <span className="px-2.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 text-[10px] font-extrabold">
              {t("form.quick_assistant")}
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {t("form.import_how_to_get")}
          </p>
          <p className="text-[11px] text-orange-700/85 dark:text-orange-300/85 font-medium pt-0.5">
            {t("help.new_share_trick")}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <span className="material-symbols-outlined text-base text-slate-400 absolute left-3.5 top-2.5 pointer-events-none">
              link
            </span>
            <input
              type="text"
              inputMode="url"
              name="googleMapsUrl"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setAllowNonMapsUrl(false);
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData("text").trim();
                const rawCoords = !/https?:\/\//i.test(pasted) ? parseRawCoordinates(pasted) : null;
                if (rawCoords) {
                  e.preventDefault();
                  const coordText = `${rawCoords.latitude}, ${rawCoords.longitude}`;
                  setUrl(coordText);
                  setAllowNonMapsUrl(false);
                  setTimeout(() => handleAutoResolve(coordText), 0);
                  return;
                }
                const cleanUrl = extractFirstUrl(pasted);
                if (/^https?:\/\//i.test(cleanUrl) && /(google|goo\.gl|g\.co|share\.google|maps)/i.test(cleanUrl)) {
                  e.preventDefault();
                  setUrl(cleanUrl);
                  setAllowNonMapsUrl(false);
                  setTimeout(() => handleAutoResolve(cleanUrl, pasted), 0);
                }
              }}
              placeholder={t("form.import_placeholder")}
              className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500 transition"
            />
          </div>
          <button
            type="button"
            onClick={() => handleAutoResolve()}
            disabled={resolving || !url}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0 shadow-xs transition active:scale-95 disabled:opacity-40 cursor-pointer"
          >
            <span className={`material-symbols-outlined text-sm leading-none ${resolving ? "animate-spin" : ""}`}>
              {resolving ? "progress_activity" : "auto_awesome"}
            </span>
            <span>{resolving ? t("form.analyzing") : t("form.analyze_button")}</span>
          </button>
          {aiEnabled && (
            <button
              type="button"
              onClick={() => void runAiEnrich()}
              disabled={enrichingAi || resolving || (!name.trim() && !notes.trim() && !lastRawPastedRef.current)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shrink-0 shadow-xs transition active:scale-95 disabled:opacity-40 cursor-pointer"
            >
              <span className={`material-symbols-outlined text-sm leading-none ${enrichingAi ? "animate-spin" : ""}`}>
                {enrichingAi ? "progress_activity" : "auto_awesome"}
              </span>
              <span>{enrichingAi ? t("ai.enrich_loading") : t("ai.enrich_btn")}</span>
            </button>
          )}
        </div>

        {isNonMapsUrl ? (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 space-y-2">
            <div className="flex items-start gap-2 font-semibold leading-snug">
              <span className="material-symbols-outlined text-sm text-amber-600 shrink-0 mt-0.5 leading-none">
                warning
              </span>
              <span>{t("form.non_maps_url_warning")}</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setUrl("");
                  setAllowNonMapsUrl(false);
                }}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 cursor-pointer transition"
              >
                {t("form.remove_url_btn")}
              </button>
              {!allowNonMapsUrl && (
                <button
                  type="button"
                  onClick={() => setAllowNonMapsUrl(true)}
                  className="px-2.5 py-1 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer transition"
                >
                  {t("form.keep_url_anyway_btn")}
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <span className="material-symbols-outlined text-xs text-slate-400 leading-none">info</span>
            <span>{t("form.import_hint")}</span>
          </p>
        )}
      </section>

      {/* 2. Tarjeta: Nombre del sitio */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-3.5 sm:p-5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
            {t("form.name_label")}
          </label>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Requerido
          </span>
        </div>

        <div className="relative">
          <input
            type="text"
            name="name"
            required
            autoComplete="off"
            value={name}
            onChange={(e) => handleNameInputChange(e.target.value)}
            onFocus={() => nameSuggestions.length > 0 && setShowNameSuggestions(true)}
            onBlur={() => setTimeout(() => setShowNameSuggestions(false), 180)}
            placeholder={t("form.name_placeholder")}
            className="w-full px-4 py-3 pr-10 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-[#f8f9ff] dark:bg-slate-800/80 text-base sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500 font-bold transition"
          />
          {isSearchingName && (
            <span className="material-symbols-outlined text-base text-orange-500 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none leading-none">
              progress_activity
            </span>
          )}
          {showNameSuggestions && nameSuggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700">
              {nameSuggestions.map((r, i) => {
                const isFood = isFoodResult(r);
                return (
                  <button
                    key={i}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyOsmPlaceResult(r, true);
                      setShowNameSuggestions(false);
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-orange-50 dark:hover:bg-orange-950/30 transition flex items-start gap-2.5 cursor-pointer"
                  >
                    <span
                      className={`material-symbols-outlined text-base mt-0.5 shrink-0 leading-none ${
                        isFood ? "text-orange-600 dark:text-orange-400" : r.road ? "text-slate-400" : "text-sky-500"
                      }`}
                    >
                      {isFood ? "restaurant" : r.road ? "location_on" : "location_city"}
                    </span>
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {r.name || r.road || r.displayName.split(",")[0]}
                        </span>
                        {isFood && r.extratags?.amenity && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[9px] font-bold uppercase tracking-wide">
                            {r.extratags.amenity.replaceAll("_", " ")}
                          </span>
                        )}
                        {r.source && (
                          <span className="ml-auto shrink-0 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700/70 text-slate-500 dark:text-slate-300 text-[9px] font-semibold">
                            {r.source === "photon" ? "Photon" : "OSM"}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 truncate">
                        {r.road ? `${r.road}${r.city ? `, ${r.city}` : ""}` : r.displayName}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

          {/* Aviso de local existente en otro espacio (Punto 4A: Detectar e importar) */}
          {crossSpaceMatches.length > 0 && !dismissedCrossSpace && (
            <div className="mt-2 p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800/60 space-y-2 gm-tab-in">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-sky-600 leading-none">
                    content_paste_go
                  </span>
                  <span>{t("form.cross_space_found_title")}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDismissedCrossSpace(true)}
                  className="text-xs text-sky-700 dark:text-sky-300 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="space-y-1.5">
                {crossSpaceMatches.map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-sky-200/70 dark:border-sky-800/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {m.name} · {m.spaceIcon} {m.spaceName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {[m.city, m.address].filter(Boolean).join(" — ")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setName(m.name);
                        if (m.address) setAddress(m.address);
                        if (m.city) setCity(m.city);
                        if (m.latitude != null) setLat(String(m.latitude));
                        if (m.longitude != null) setLng(String(m.longitude));
                        if (m.googleMapsUrl) {
                          setUrl(m.googleMapsUrl);
                          setAllowNonMapsUrl(false);
                        }
                        setDismissedCrossSpace(true);
                        toast(t("form.cross_space_imported_toast", { space: m.spaceName }), {
                          kind: "success",
                        });
                      }}
                      className="w-full sm:w-auto px-3 py-1.5 sm:py-1 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold shrink-0 cursor-pointer transition text-center"
                    >
                      {t("form.cross_space_import_btn")}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Aviso no bloqueante de posibles duplicados */}
        {duplicates.length > 0 && !dismissedDuplicates && (
          <div className="mt-2 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 space-y-2 animate-in fade-in duration-150">
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base text-amber-600 leading-none">
                  warning
                </span>
                <span>
                  {duplicates.length === 1
                    ? t("form.duplicate_single")
                    : t("form.duplicate_multiple", { count: duplicates.length })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDismissedDuplicates(true)}
                className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400 hover:underline shrink-0 cursor-pointer"
              >
                {t("form.duplicate_dismiss")}
              </button>
            </div>
            <div className="space-y-1.5">
              {duplicates.map((dup) => (
                <div
                  key={dup.id}
                  className="p-2.5 sm:px-3 rounded-xl bg-white/95 dark:bg-slate-900/90 border border-amber-200/80 dark:border-amber-800/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {dup.name}{" "}
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400 text-[11px]">
                        ({dup.priceRange})
                      </span>
                      {dup.locationsCount && dup.locationsCount > 1 && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[10px] font-bold">
                          {t("cards.branches_count", { count: dup.locationsCount })}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {t(`form.duplicate_reason_${dup.reasonCode}`)}
                      {dup.distanceMeters !== null && dup.reasonCode !== "nearby"
                        ? ` (${dup.distanceMeters} m)`
                        : dup.distanceMeters !== null
                          ? ` • ${dup.distanceMeters} m`
                          : ""}
                      {dup.city ? ` • ${dup.city}` : ""}
                      {dup.address ? ` • ${dup.address}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitPlace(false, dup.id)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-3 py-1.5 sm:py-1 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-bold text-[11px] transition disabled:opacity-50 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[13px] leading-none">
                        add_location_alt
                      </span>
                      <span>{t("form.group_here_btn")}</span>
                    </button>
                    <Link
                      href={`/?focus=${encodeURIComponent(dup.id)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 sm:py-1 rounded-full bg-[#f2f3ff] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] shrink-0 transition text-center"
                    >
                      {t("form.duplicate_view_catalog")}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 3. Tarjeta: Ubicación y Coordenadas */}
      <section
        ref={locationSectionRef}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-3.5 sm:p-5 shadow-xs space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-lg text-orange-600 leading-none">
              location_on
            </span>
            <span>{t("form.location_and_coords")}</span>
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-[#f2f3ff] dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-extrabold uppercase tracking-wider">
            Paso clave
          </span>
        </div>

        <LocationPicker
          initialCity={city}
          initialAddress={address}
          initialLat={lat}
          initialLng={lng}
          onLocationChange={(loc) => {
            setCity(loc.city);
            setAddress(loc.address);
            setLat(loc.latitude);
            setLng(loc.longitude);
          }}
          onPlaceNameSelect={(selectedName) => {
            setName(selectedName);
          }}
          onPlaceResultSelect={(result) => {
            applyOsmPlaceResult(result, false);
          }}
        />
      </section>

      {/* 4. Tarjeta: ¿Para qué plan es? */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-3.5 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              {t("form.occasions_label")}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t("form.occasions_hint", { count: availableOccasions.length })}
            </p>
          </div>
          {selectedOccasions.length > 0 && (
            <span className="px-2.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 text-[10px] font-extrabold shrink-0">
              {selectedOccasions.length} {selectedOccasions.length === 1 ? "seleccionado" : "seleccionados"}
            </span>
          )}
        </div>

        <OccasionPicker
          occasions={availableOccasions}
          selectedOccasions={selectedOccasions}
          onToggle={toggleOccasion}
          label=""
          renderHiddenInputs
        />
      </section>

      {/* 5. Tarjeta: Presupuesto aproximado */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-3.5 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            {t("form.price_label")}
          </h2>
          <span className="text-[11px] text-slate-400 font-medium">
            Precio medio por comensal
          </span>
        </div>

        <div className="p-1.5 rounded-2xl bg-[#f2f3ff] dark:bg-slate-800/80 grid grid-cols-3 sm:grid-cols-5 gap-1.5">
          {PRICE_OPTIONS.map((p) => {
            const isSelected = priceRange === p.id;
            return (
              <button
                type="button"
                key={p.id}
                onClick={() => setPriceRange(p.id)}
                className={`py-2 px-1.5 rounded-xl transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                  isSelected
                    ? "bg-slate-900 dark:bg-orange-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/60"
                }`}
              >
                <span className="text-xs font-extrabold leading-tight">{p.id}</span>
                <span
                  className={`text-[10px] leading-tight whitespace-nowrap ${
                    isSelected ? "text-white/85 font-semibold" : "text-slate-400 font-medium"
                  }`}
                >
                  {p.hint}
                </span>
              </button>
            );
          })}
        </div>
        <input type="hidden" name="priceRange" value={priceRange} />
      </section>

      {/* 6. Tarjeta: Etiquetas y especialidades */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-3.5 sm:p-5 shadow-xs">
        <TagInput
          availableTags={popularTags}
          selectedTags={selectedTags}
          onSelectedTagsChange={setSelectedTags}
        />
      </section>

      {/* 7. Tarjeta: Notas y Recomendación */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-3.5 sm:p-5 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <label className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            {t("form.notes_label")}
          </label>
          <span className="text-[11px] text-slate-400 font-medium">
            {t("form.public_for_community")}
          </span>
        </div>
        <textarea
          name="notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t("form.notes_placeholder")}
          className="w-full px-4 py-3 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-[#f8f9ff] dark:bg-slate-800/80 text-base sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500 resize-y transition"
        />
      </section>

      {/* 7b. Asignación de autor (solo superadmins o admins del grupo destino) */}
      {assignableAuthors.length > 0 && (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-3.5 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              {t("form.author_label")}
            </h2>
            <p className="text-[11px] text-slate-400 font-medium">
              {t("form.public_for_community")}
            </p>
          </div>
          <SearchableSelect
            value={createdById}
            onChange={setCreatedById}
            options={assignableAuthors.map((u) => ({
              value: u.id,
              label: u.username ? `@${u.username}` : u.name,
              subtitle: u.username ? u.name : undefined,
              icon: <span>{u.isGhost ? "👻" : "👤"}</span>,
            }))}
            searchPlaceholder={t("friends_filter.search_placeholder")}
            ariaLabel={t("form.author_label")}
            className="w-full sm:w-72"
            buttonClassName="w-full justify-between !py-2 !px-3.5 !text-xs bg-[#f8f9ff] dark:bg-slate-800 border-slate-200 dark:border-slate-700"
          />
          <input type="hidden" name="createdById" value={createdById} />
        </section>
      )}

      {/* 8. Campo oculto del espacio destino (gestionado desde el banner superior) */}
      <input type="hidden" name="targetSpace" value={targetSpace} />

      {/* Confirmación explícita en servidor si se detecta un establecimiento duplicado o con mismo nombre */}
      {blockedDuplicates.length > 0 && (() => {
        const isSameNameOnly = blockedDuplicates.every((d) => d.reason === "same_name");
        return (
        <div
          ref={duplicateBlockRef}
          className={`rounded-3xl border-2 p-4 sm:p-5 space-y-3 shadow-sm animate-in fade-in duration-150 ${
            isSameNameOnly
              ? "bg-orange-50/95 dark:bg-orange-950/35 border-orange-300 dark:border-orange-700/80"
              : "bg-amber-50/95 dark:bg-amber-950/45 border-amber-300 dark:border-amber-700/80"
          }`}
        >
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-xl text-orange-600 dark:text-orange-400 shrink-0 leading-none mt-0.5">
              {isSameNameOnly ? "add_location_alt" : "warning"}
            </span>
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-xs sm:text-sm font-extrabold text-amber-950 dark:text-amber-100">
                {isSameNameOnly
                  ? t("form.same_name_title")
                  : t("form.duplicate_blocked_title")}
              </h3>
              <p className="text-[11px] sm:text-xs text-amber-900/90 dark:text-amber-200/90 leading-snug">
                {isSameNameOnly
                  ? t("form.same_name_desc")
                  : t("form.duplicate_blocked_desc")}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            {blockedDuplicates.map((dup) => (
              <div
                key={dup.id}
                className="p-2.5 sm:px-3 rounded-2xl bg-white/95 dark:bg-slate-900/90 border border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                    {dup.name}{" "}
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 text-[11px]">
                      ({dup.priceRange})
                    </span>
                    {dup.locationsCount && dup.locationsCount > 1 && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[10px] font-bold">
                        {t("cards.branches_count", { count: dup.locationsCount })}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {t(`form.duplicate_reason_${dup.reason}`)}
                    {dup.city ? ` • ${dup.city}` : ""}
                    {dup.address ? ` • ${dup.address}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => submitPlace(false, dup.id)}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-3 py-1.5 sm:py-1 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-bold text-[11px] transition disabled:opacity-50 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[13px] leading-none">add_location_alt</span>
                    <span>{t("form.group_here_btn")}</span>
                  </button>
                  <Link
                    href={`/?focus=${encodeURIComponent(dup.id)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 sm:py-1 rounded-full bg-[#f2f3ff] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] shrink-0 transition text-center"
                  >
                    {t("form.duplicate_view_catalog")}
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitPlace(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition disabled:opacity-50 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm leading-none">add_business</span>
              <span>
                {submitting
                  ? t("form.saving_button")
                  : isSameNameOnly
                  ? t("form.save_separate_anyway")
                  : t("form.duplicate_save_anyway")}
              </span>
            </button>
          </div>
        </div>
        );
      })()}

      {/* Botones finales */}
      <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
        <Link
          href="/"
          className="w-full sm:w-auto text-center px-6 py-3 rounded-full bg-[#f2f3ff] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs sm:text-sm transition"
        >
          {t("common.cancel")}
        </Link>
        <button
          type="submit"
          disabled={submitting || hasUnresolvedNonMapsUrl || !targetSpace || blockedDuplicates.length > 0}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs sm:text-sm shadow-md shadow-orange-600/25 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
        >
          <span className="material-symbols-outlined text-base leading-none">add_location_alt</span>
          <span>{submitting ? t("form.saving_button") : t("form.save_button")}</span>
        </button>
      </div>
    </form>
  );
}
