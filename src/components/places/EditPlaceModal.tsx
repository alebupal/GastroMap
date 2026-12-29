"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { GeocodingResult } from "@/lib/geocoding";
import {
  updatePlaceAction,
  parseUrlAction,
  searchAddressAction,
  addPlaceLocationAction,
  deletePlaceLocationAction,
  promotePlaceLocationAction,
  type PlaceWithDetails,
} from "@/lib/actions/places";
import type { PlaceLocation } from "@/db/schema";
import { getAssignableAuthorsAction, type AssignableAuthorOption } from "@/lib/actions/users";
import { enrichPlaceDraftWithAiAction, getAiStatusAction } from "@/lib/actions/ai";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/Toast";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { TagInput } from "./TagInput";
import { OccasionPicker } from "./OccasionPicker";
import { LocationPicker } from "./LocationPicker";
import { formatCityCountry } from "@/lib/location";
import {
  isSupportedMapInput,
  isAppleMapsUrl,
  parseRawCoordinates,
  extractFirstUrl,
} from "@/lib/maps";
import { useSwipeToClose, SheetHandle } from "@/components/ui/BottomSheet";

const PRICE_OPTIONS = [
  { id: "???", label: "???" },
  { id: "€", label: "< 20 €" },
  { id: "€€", label: "20-30 €" },
  { id: "€€€", label: "30-40 €" },
  { id: "€€€€", label: "> 40 €" },
];

interface EditPlaceModalProps {
  place: PlaceWithDetails;
  occasionsList: Array<{ id: string; name: string; icon: string }>;
  availableTags: string[];
  isOpen: boolean;
  onClose: () => void;
  canReassignAuthor?: boolean;
  initialOpenAddBranch?: boolean;
}

export function EditPlaceModal({
  place,
  occasionsList,
  availableTags,
  isOpen,
  onClose,
  canReassignAuthor = false,
  initialOpenAddBranch = false,
}: EditPlaceModalProps) {
  const { t, locale } = useT();
  const { toast } = useToast();
  const router = useRouter();
  const sheet = useSwipeToClose(onClose);
  const [name, setName] = useState(place.name);
  const [googleMapsUrl, setGoogleMapsUrl] = useState(place.googleMapsUrl || "");
  const [city, setCity] = useState(place.city || "");
  const [address, setAddress] = useState(place.address || "");
  const [lat, setLat] = useState(place.latitude != null ? String(place.latitude) : "");
  const [lng, setLng] = useState(place.longitude != null ? String(place.longitude) : "");
  const [priceRange, setPriceRange] = useState(place.priceRange || "???");
  const [selectedOccasions, setSelectedOccasions] = useState<string[]>(place.occasions || []);
  const [selectedTags, setSelectedTags] = useState<string[]>(place.tags || []);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [enrichingAi, setEnrichingAi] = useState(false);
  const [notes, setNotes] = useState(place.notes || "");
  const [isClosed, setIsClosed] = useState(place.isClosed ?? false);
  const [createdById, setCreatedById] = useState(place.createdById);
  const [assignableAuthors, setAssignableAuthors] = useState<AssignableAuthorOption[]>([]);
  const [extraLocations, setExtraLocations] = useState<PlaceLocation[]>(place.extraLocations || []);
  const [showAddBranch, setShowAddBranch] = useState(initialOpenAddBranch);
  const branchesSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen && initialOpenAddBranch) {
      setShowAddBranch(true);
      const timer = setTimeout(() => {
        branchesSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen, initialOpenAddBranch]);
  const [branchMapsUrl, setBranchMapsUrl] = useState("");
  const [branchAddressQuery, setBranchAddressQuery] = useState("");
  const [branchSuggestions, setBranchSuggestions] = useState<GeocodingResult[]>([]);
  const [branchSearching, setBranchSearching] = useState(false);
  const [branchAddress, setBranchAddress] = useState("");
  const [branchCity, setBranchCity] = useState("");
  const [branchLat, setBranchLat] = useState("");
  const [branchLng, setBranchLng] = useState("");
  const [branchResolving, setBranchResolving] = useState(false);
  const [branchSaving, setBranchSaving] = useState(false);
  const [branchBusyId, setBranchBusyId] = useState<string | null>(null);
  const [branchError, setBranchError] = useState<string | null>(null);

  useEffect(() => {
    const q = branchAddressQuery.trim();
    if (!showAddBranch || q.length < 3) {
      setBranchSuggestions([]);
      setBranchSearching(false);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setBranchSearching(true);
      try {
        const res = await searchAddressAction(q, {
          lat: place.latitude ?? undefined,
          lng: place.longitude ?? undefined,
          city: place.city || undefined,
          lang: locale === "en" ? "en" : "es",
          limit: 6,
        });
        if (active) setBranchSuggestions(Array.isArray(res) ? res : []);
      } catch {
        if (active) setBranchSuggestions([]);
      } finally {
        if (active) setBranchSearching(false);
      }
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [branchAddressQuery, showAddBranch, place.latitude, place.longitude]);

  useEffect(() => {
    setExtraLocations(place.extraLocations || []);
  }, [place.extraLocations]);

  useEffect(() => {
    if (isOpen && canReassignAuthor) {
      getAssignableAuthorsAction(place.groupId ?? null).then(setAssignableAuthors);
    }
  }, [isOpen, canReassignAuthor, place.groupId]);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen]);

  async function handleEnrichAi() {
    if (!aiEnabled || enrichingAi || !name.trim()) return;
    setEnrichingAi(true);
    try {
      const res = await enrichPlaceDraftWithAiAction({
        name: name.trim(),
        description: notes.trim() || undefined,
        existingTags: availableTags,
        availableOccasions: occasionsList.map((o) => ({ id: o.id, name: o.name })),
        locale: locale === "en" ? "en" : "es",
      });
      if (res.error || !res.enrichment) {
        toast(res.error || t("ai.enrich_error"), { kind: "error" });
        return;
      }
      const info = res.enrichment;
      if (info.priceRange && priceRange === "???") {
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
      if (info.summaryNote || dishesLine) {
        setNotes((prev) => {
          const trim = prev.trim();
          const additions: string[] = [];
          if (info.summaryNote && !trim.includes(info.summaryNote)) additions.push(info.summaryNote);
          if (dishesLine && !trim.toLowerCase().includes(info.dishes[0].toLowerCase())) additions.push(dishesLine);
          if (additions.length === 0) return prev;
          return trim ? `${trim}\n${additions.join("\n")}` : additions.join("\n");
        });
      }
      toast(t("ai.enrich_done"), { kind: "success" });
    } catch {
      toast(t("ai.enrich_error"), { kind: "error" });
    } finally {
      setEnrichingAi(false);
    }
  }

  const [resolving, setResolving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allowNonMapsUrl, setAllowNonMapsUrl] = useState(false);

  const isNonMapsUrl = Boolean(googleMapsUrl.trim()) && !isSupportedMapInput(googleMapsUrl);
  const hasUnresolvedNonMapsUrl = isNonMapsUrl && !allowNonMapsUrl;

  // Asegurar que las ocasiones de la ficha se muestren aunque la lista externa viniera parcial
  const mergedOccasions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; icon: string }>();
    (occasionsList || []).forEach((occ) => map.set(occ.id, occ));
    (place.occasions || []).forEach((occId) => {
      if (!map.has(occId)) {
        map.set(occId, { id: occId, name: occId, icon: "🍽️" });
      }
    });
    return Array.from(map.values());
  }, [occasionsList, place.occasions]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function toggleOccasion(occId: string) {
    setSelectedOccasions((prev) =>
      prev.includes(occId) ? prev.filter((id) => id !== occId) : [...prev, occId]
    );
  }

  async function handleAutoResolve(rawUrl?: string) {
    const rawTarget = (rawUrl ?? googleMapsUrl).trim();
    if (!rawTarget) return;
    const rawCoords = !/https?:\/\//i.test(rawTarget) ? parseRawCoordinates(rawTarget) : null;
    const target = rawCoords ? rawTarget : extractFirstUrl(rawTarget);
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
    try {
      const parsed = await parseUrlAction(target);
      const nextUrl = parsed.canonicalMapsUrl || parsed.resolvedUrl;
      if (!parsed.latitude && !parsed.name) {
        toast(t("form.import_nothing"), { kind: "info" });
      } else if (wasIndirectShare && parsed.canonicalMapsUrl) {
        toast(t("form.share_google_converted_toast"), { kind: "success" });
      } else {
        toast(t("form.import_ok"), { kind: "success" });
      }
      if (parsed.name && !name.trim()) setName(parsed.name);
      if (parsed.latitude) setLat(String(parsed.latitude));
      if (parsed.longitude) setLng(String(parsed.longitude));
      if (nextUrl) setGoogleMapsUrl(nextUrl);
      if (parsed.priceRange && priceRange === "???") setPriceRange(parsed.priceRange);
      if (parsed.description && !notes.trim()) setNotes(parsed.description);
      if (
        parsed.suggestedOccasions &&
        parsed.suggestedOccasions.length > 0 &&
        selectedOccasions.length === 0
      ) {
        const validIds = new Set(mergedOccasions.map((o) => o.id));
        const matched = parsed.suggestedOccasions.filter((id) => validIds.has(id));
        if (matched.length > 0) setSelectedOccasions(matched);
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
        setCity(
          formatCityCountry(parsed.locationDetails.city, parsed.locationDetails.country)
        );
      }
    } catch {
      setError(t("form.maps_parse_error"));
    } finally {
      setResolving(false);
    }
  }

  async function handleAnalyzeBranchUrl(overrideRaw?: string) {
    const rawTarget = (overrideRaw ?? branchMapsUrl).trim();
    if (!rawTarget) return;
    const rawCoords = !/https?:\/\//i.test(rawTarget) ? parseRawCoordinates(rawTarget) : null;
    const target = rawCoords ? rawTarget : extractFirstUrl(rawTarget);
    setBranchResolving(true);
    setBranchError(null);
    try {
      const parsed = await parseUrlAction(target);
      if (parsed.canonicalMapsUrl || parsed.resolvedUrl) {
        setBranchMapsUrl(parsed.canonicalMapsUrl || parsed.resolvedUrl || target);
      }
      if (parsed.latitude) setBranchLat(String(parsed.latitude));
      if (parsed.longitude) setBranchLng(String(parsed.longitude));
      if (parsed.address) {
        setBranchAddress(parsed.address);
      } else if (parsed.locationDetails?.road) {
        setBranchAddress(
          `${parsed.locationDetails.road}${
            parsed.locationDetails.postcode ? `, ${parsed.locationDetails.postcode}` : ""
          }`
        );
      }
      if (parsed.locationDetails?.city) {
        setBranchCity(formatCityCountry(parsed.locationDetails.city, parsed.locationDetails.country));
      }
    } catch {
      setBranchError(t("form.maps_parse_error"));
    } finally {
      setBranchResolving(false);
    }
  }

  async function handleAddBranch() {
    const parsedLat = branchLat ? parseFloat(branchLat) : NaN;
    const parsedLng = branchLng ? parseFloat(branchLng) : NaN;
    if (isNaN(parsedLat) || isNaN(parsedLng)) {
      setBranchError(t("location.coords_required"));
      return;
    }
    setBranchSaving(true);
    setBranchError(null);
    const res = await addPlaceLocationAction(place.id, {
      address: branchAddress || null,
      city: branchCity || null,
      latitude: parsedLat,
      longitude: parsedLng,
      googleMapsUrl: branchMapsUrl || null,
    });
    setBranchSaving(false);
    if (res.error) {
      setBranchError(res.error);
      return;
    }
    if (res.location) {
      setExtraLocations((prev) => [...prev, res.location!]);
    }
    setBranchMapsUrl("");
    setBranchAddress("");
    setBranchCity("");
    setBranchLat("");
    setBranchLng("");
    setShowAddBranch(false);
    toast(t("form.branch_added_toast"), { kind: "success" });
    router.refresh();
  }

  async function handlePromoteBranch(loc: PlaceLocation) {
    setBranchBusyId(loc.id);
    const res = await promotePlaceLocationAction(place.id, loc.id);
    setBranchBusyId(null);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    const prevPrimary = {
      address: address || null,
      city: city || null,
      latitude: lat ? parseFloat(lat) : null,
      longitude: lng ? parseFloat(lng) : null,
      googleMapsUrl: googleMapsUrl || null,
    };
    setAddress(loc.address || "");
    setCity(loc.city || "");
    setLat(loc.latitude != null ? String(loc.latitude) : "");
    setLng(loc.longitude != null ? String(loc.longitude) : "");
    setGoogleMapsUrl(loc.googleMapsUrl || "");
    setExtraLocations((prev) =>
      prev.map((item) =>
        item.id === loc.id
          ? {
              ...item,
              address: prevPrimary.address,
              city: prevPrimary.city,
              label: prevPrimary.city,
              latitude: prevPrimary.latitude,
              longitude: prevPrimary.longitude,
              googleMapsUrl: prevPrimary.googleMapsUrl,
            }
          : item
      )
    );
    toast(t("form.branch_promoted_toast"), { kind: "success" });
    router.refresh();
  }

  async function handleDeleteBranch(locId: string) {
    setBranchBusyId(locId);
    const res = await deletePlaceLocationAction(place.id, locId);
    setBranchBusyId(null);
    if (res.error) {
      toast(res.error, { kind: "error" });
      return;
    }
    setExtraLocations((prev) => prev.filter((item) => item.id !== locId));
    toast(t("form.branch_deleted_toast"), { kind: "success" });
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    formData.set("name", name);
    formData.set("googleMapsUrl", googleMapsUrl);
    formData.set("city", city);
    formData.set("address", address);
    formData.set("latitude", lat);
    formData.set("longitude", lng);
    formData.set("priceRange", priceRange);
    formData.set("notes", notes);
    formData.set("isClosed", isClosed ? "true" : "false");
    if (canReassignAuthor && createdById) {
      formData.set("createdById", createdById);
    }

    formData.delete("occasions");
    selectedOccasions.forEach((occ) => formData.append("occasions", occ));

    const res = await updatePlaceAction(place.id, formData);
    setSaving(false);

    if (res.error) {
      setError(res.error);
    } else {
      onClose();
      if (typeof window !== "undefined") {
        const nextUrl = new URL(window.location.href);
        if (nextUrl.pathname === "/") {
          nextUrl.searchParams.set("focus", place.id);
          window.location.href = nextUrl.toString();
        } else {
          window.location.reload();
        }
      }
    }
  }

  const mergedTags = Array.from(new Set([...availableTags, ...(place.tags || [])]));

  if (typeof document === "undefined") return null;

  const modalContent = (
    <div
      style={sheet.backdropStyle}
      className="fixed inset-0 !mt-0 z-[1200] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm gm-backdrop-in text-left"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        style={sheet.sheetStyle}
        {...sheet.sheetHandlers}
        className="w-full max-h-[95dvh] sm:max-h-[92dvh] sm:max-w-2xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden gm-modal-in"
      >
        <SheetHandle {...sheet.handleHandlers} />
        {/* Cabecera */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/60 dark:border-orange-900/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-xl">edit_location_alt</span>
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100 truncate tracking-tight">
                {t("form.edit_title")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {place.name}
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

        {/* Formulario scrollable + pie fijo */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-xs font-medium flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm leading-none shrink-0">warning</span>
              <span>{error}</span>
            </div>
          )}

          {/* Nombre */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t("form.name_label")}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {/* Enlace Google Maps */}
          <div className="space-y-1.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t("form.import_label")}
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                {t("form.import_how_to_get")}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                inputMode="url"
                value={googleMapsUrl}
                onChange={(e) => {
                  setGoogleMapsUrl(e.target.value);
                  setAllowNonMapsUrl(false);
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text").trim();
                  const rawCoords = !/https?:\/\//i.test(pasted) ? parseRawCoordinates(pasted) : null;
                  if (rawCoords) {
                    e.preventDefault();
                    const coordText = `${rawCoords.latitude}, ${rawCoords.longitude}`;
                    setGoogleMapsUrl(coordText);
                    setAllowNonMapsUrl(false);
                    setTimeout(() => handleAutoResolve(coordText), 0);
                    return;
                  }
                  const cleanUrl = extractFirstUrl(pasted);
                  if (/^https?:\/\//i.test(cleanUrl) && /(google|goo\.gl|g\.co|share\.google|maps)/i.test(cleanUrl)) {
                    e.preventDefault();
                    setGoogleMapsUrl(cleanUrl);
                    setAllowNonMapsUrl(false);
                    setTimeout(() => handleAutoResolve(cleanUrl), 0);
                  }
                }}
                placeholder={t("form.import_placeholder")}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-orange-500"
              />
              <button
                type="button"
                onClick={() => handleAutoResolve()}
                disabled={resolving || !googleMapsUrl.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0 shadow-xs transition active:scale-95 disabled:opacity-40 cursor-pointer"
              >
                <span className={`material-symbols-outlined text-sm leading-none ${resolving ? "animate-spin" : ""}`}>
                  {resolving ? "progress_activity" : "auto_awesome"}
                </span>
                <span>{resolving ? t("form.analyzing") : t("form.analyze_button")}</span>
              </button>
            </div>
            {isNonMapsUrl && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 space-y-2">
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
                      setGoogleMapsUrl("");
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
            )}
          </div>

          {/* Ubicación */}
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
          />

          {/* Planes / Ocasiones (con buscador y Mostrar más) */}
          <OccasionPicker
            occasions={mergedOccasions}
            selectedOccasions={selectedOccasions}
            onToggle={toggleOccasion}
            label={t("places.plans_title")}
          />

          {/* Precio */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {t("form.price_label")}
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {PRICE_OPTIONS.map((p) => {
                const isSelected = priceRange === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPriceRange(p.id)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-bold transition cursor-pointer border text-center ${isSelected
                      ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 shadow-xs"
                      : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                      }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Etiquetas */}
          <TagInput
            availableTags={mergedTags}
            initialTags={place.tags || []}
            selectedTags={selectedTags}
            onSelectedTagsChange={setSelectedTags}
          />

          {/* Notas públicas */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t("form.notes_label")}
              </label>
              <div className="flex items-center gap-1.5">
                {aiEnabled && (
                  <button
                    type="button"
                    disabled={enrichingAi || !name.trim()}
                    onClick={() => void handleEnrichAi()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-[11px] font-bold text-white transition cursor-pointer"
                  >
                    <span className={`material-symbols-outlined text-[13px] leading-none ${enrichingAi ? "animate-spin" : ""}`}>
                      {enrichingAi ? "progress_activity" : "auto_awesome"}
                    </span>
                    <span>{enrichingAi ? t("ai.enrich_loading") : t("ai.enrich_btn")}</span>
                  </button>
                )}
              </div>
            </div>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("form.notes_placeholder")}
              className="w-full min-h-[84px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-orange-500 resize-y"
            />
          </div>

          {/* Otras direcciones / Sedes agrupadas */}
          <div
            ref={branchesSectionRef}
            className="p-3 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 space-y-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base text-orange-600 leading-none">
                  storefront
                </span>
                <span>
                  {t("form.extra_branches_title")} ({1 + extraLocations.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddBranch((prev) => !prev);
                  setBranchError(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-100 dark:bg-orange-950/60 hover:bg-orange-200 dark:hover:bg-orange-900/60 text-orange-700 dark:text-orange-300 font-bold text-[11px] transition cursor-pointer"
              >
                <span className="material-symbols-outlined text-xs leading-none">
                  {showAddBranch ? "close" : "add_location_alt"}
                </span>
                <span>{showAddBranch ? t("common.cancel") : t("form.add_branch_btn")}</span>
              </button>
            </div>

            {extraLocations.length > 0 && (
              <div className="space-y-1.5">
                {extraLocations.map((loc) => (
                  <div
                    key={loc.id}
                    className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {[loc.city, loc.address].filter(Boolean).join(" • ") ||
                          `${loc.latitude?.toFixed(4)}, ${loc.longitude?.toFixed(4)}`}
                      </div>
                      {loc.latitude != null && loc.longitude != null && (
                        <div className="text-[10px] text-slate-400 font-mono">
                          {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={branchBusyId === loc.id}
                        onClick={() => handlePromoteBranch(loc)}
                        className="px-2 py-1 rounded-lg bg-[#f2f3ff] dark:bg-slate-800 hover:bg-orange-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[10.5px] transition cursor-pointer disabled:opacity-40"
                      >
                        {t("form.make_primary_branch")}
                      </button>
                      <button
                        type="button"
                        disabled={branchBusyId === loc.id}
                        onClick={() => handleDeleteBranch(loc.id)}
                        aria-label={t("common.delete")}
                        className="p-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 transition cursor-pointer disabled:opacity-40"
                      >
                        <span className="material-symbols-outlined text-sm leading-none block">
                          delete
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {showAddBranch && (
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-orange-200/80 dark:border-orange-900/50 space-y-2.5">
                {branchError && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    {branchError}
                  </p>
                )}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={branchMapsUrl}
                    onChange={(e) => setBranchMapsUrl(e.target.value)}
                    onPaste={(e) => {
                      const pasted = e.clipboardData.getData("text").trim();
                      const rawCoords = !/https?:\/\//i.test(pasted) ? parseRawCoordinates(pasted) : null;
                      if (rawCoords) {
                        e.preventDefault();
                        const coordText = `${rawCoords.latitude}, ${rawCoords.longitude}`;
                        setBranchMapsUrl(coordText);
                        setTimeout(() => handleAnalyzeBranchUrl(coordText), 0);
                        return;
                      }
                      const cleanUrl = extractFirstUrl(pasted);
                      if (/^https?:\/\//i.test(cleanUrl) && /(google|goo\.gl|g\.co|share\.google|maps)/i.test(cleanUrl)) {
                        e.preventDefault();
                        setBranchMapsUrl(cleanUrl);
                        setTimeout(() => handleAnalyzeBranchUrl(cleanUrl), 0);
                      }
                    }}
                    placeholder={t("form.import_placeholder")}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={branchResolving || !branchMapsUrl.trim()}
                    onClick={() => handleAnalyzeBranchUrl()}
                    className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold transition disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    {branchResolving ? t("form.analyzing") : t("form.analyze_button")}
                  </button>
                </div>

                {/* Buscador directo por dirección o nombre (Photon + Nominatim) */}
                <div className="relative">
                  <span className="material-symbols-outlined text-sm text-orange-600 absolute left-2.5 top-2 pointer-events-none leading-none">
                    search
                  </span>
                  <input
                    type="text"
                    value={branchAddressQuery}
                    onChange={(e) => setBranchAddressQuery(e.target.value)}
                    placeholder={t("location.search_placeholder")}
                    className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#f8f9ff] dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                  {(branchSearching || branchAddressQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setBranchAddressQuery("");
                        setBranchSuggestions([]);
                      }}
                      className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                      aria-label={t("common.clear")}
                    >
                      {branchSearching ? "…" : "✕"}
                    </button>
                  )}
                  {branchSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-48 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl divide-y divide-slate-100 dark:divide-slate-800">
                      {branchSuggestions.map((s, idx) => {
                        const addr =
                          [s.road, s.houseNumber].filter(Boolean).join(" ") ||
                          s.displayName;
                        return (
                          <button
                            key={`${s.latitude}-${s.longitude}-${idx}`}
                            type="button"
                            onClick={() => {
                              setBranchAddress(addr);
                              if (s.city) {
                                setBranchCity(formatCityCountry(s.city, s.country));
                              }
                              setBranchLat(String(s.latitude));
                              setBranchLng(String(s.longitude));
                              if (!branchMapsUrl.trim()) {
                                setBranchMapsUrl(
                                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                    `${place.name} ${addr}`
                                  )}`
                                );
                              }
                              setBranchAddressQuery("");
                              setBranchSuggestions([]);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-orange-50 dark:hover:bg-slate-800 transition cursor-pointer"
                          >
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {s.name || s.displayName}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                              {addr}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={branchCity}
                    onChange={(e) => setBranchCity(e.target.value)}
                    placeholder={t("location.city_placeholder")}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={branchAddress}
                    onChange={(e) => setBranchAddress(e.target.value)}
                    placeholder={t("location.address_placeholder")}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={branchLat}
                    onChange={(e) => setBranchLat(e.target.value)}
                    placeholder={t("location.lat_label")}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-mono"
                  />
                  <input
                    type="text"
                    value={branchLng}
                    onChange={(e) => setBranchLng(e.target.value)}
                    placeholder={t("location.lng_label")}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={branchSaving}
                    onClick={handleAddBranch}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-bold text-[11px] transition disabled:opacity-50 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm leading-none">save</span>
                    <span>{branchSaving ? t("form.saving_button") : t("form.save_branch_btn")}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Reasignación de autor (solo admins) */}
          {canReassignAuthor && assignableAuthors.length > 0 && (
            <div className="p-3 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {t("form.author_label")}
              </span>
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
                className="w-full sm:w-64"
                buttonClassName="w-full justify-between !py-1.5 !px-3 !text-xs bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
              />
            </div>
          )}

          {/* Estado operativo del establecimiento */}
          <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 cursor-pointer select-none">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <span>⚠️</span>
                <span>{t("form.status_perm_closed")}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t("form.status_perm_closed_hint")}
              </p>
            </div>
            <input
              type="checkbox"
              checked={isClosed}
              onChange={(e) => setIsClosed(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 shrink-0"
            />
          </label>

          {/* Espacio actual del sitio (aislado en v2) */}
          <div className="p-3 rounded-2xl bg-[#f8f9ff] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              {t("spaces.belonging_space")}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-800/60 font-bold">
              <span>{place.groupId ? "🍻" : "🏠"}</span>
              <span>
                {place.groupId
                  ? (place as { groupName?: string | null }).groupName || t("nav.my_groups")
                  : t("spaces.personal_map")}
              </span>
            </span>
          </div>
          </div>

          {/* Acciones fijas al pie sin fugas de scroll */}
          <div className="shrink-0 px-4 sm:px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-4 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full bg-[#f2f3ff] hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              disabled={saving || hasUnresolvedNonMapsUrl}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-xs shadow-sm transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm leading-none">save</span>
              <span>{saving ? t("common.loading") : t("form.save_changes")}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
