"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { SPANISH_PROVINCES, findSpanishLocation } from "@/data/spanishLocations";
import { searchAddressAction } from "@/lib/actions/places";
import { isFoodResult } from "@/lib/photon";
import { readLastGeoBias, saveLastGeoBias } from "@/lib/osm-suggestions";
import type { GeocodingResult } from "@/lib/geocoding";
import { useT } from "@/lib/i18n/client";
import { parseCityCountry, formatCityCountry, findCountry } from "@/lib/location";
import { CountrySelect } from "@/components/ui/CountrySelect";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

interface LocationPickerProps {
  initialCity?: string;
  initialAddress?: string;
  initialLat?: string;
  initialLng?: string;
  onLocationChange?: (loc: {
    city: string;
    address: string;
    latitude: string;
    longitude: string;
  }) => void;
  onPlaceNameSelect?: (name: string) => void;
  onPlaceResultSelect?: (result: GeocodingResult) => void;
}

export function LocationPicker({
  initialCity = "",
  initialAddress = "",
  initialLat = "",
  initialLng = "",
  onLocationChange,
  onPlaceNameSelect,
  onPlaceResultSelect,
}: LocationPickerProps) {
  const { t } = useT();

  // Parsear ciudad y país iniciales
  const parsedInitial = useMemo(() => parseCityCountry(initialCity), [initialCity]);

  // País seleccionado (por defecto España si no se especifica otro)
  const [selectedCountry, setSelectedCountry] = useState<string>(
    parsedInitial.country || "España"
  );
  const [customCountry, setCustomCountry] = useState<string>("");

  // Estado selector de provincias y municipios de España (sin sesgar a una ciudad por defecto)
  const [selectedProvinceId, setSelectedProvinceId] = useState<string>(() => {
    if (parsedInitial.country === "España" && parsedInitial.city) {
      const match = findSpanishLocation(parsedInitial.city);
      if (match) return match.province.id;
    }
    return "";
  });

  const [selectedMunicipality, setSelectedMunicipality] = useState<string>(() => {
    if (parsedInitial.country === "España" && parsedInitial.city) {
      const match = findSpanishLocation(parsedInitial.city);
      if (match) return match.municipality;
    }
    return "";
  });

  // Ciudad manual cuando el país NO es España
  const [manualCity, setManualCity] = useState<string>(() => {
    return parsedInitial.country !== "España" ? parsedInitial.city : "";
  });

  // Dirección y coordenadas
  const [address, setAddress] = useState<string>(initialAddress);
  const [lat, setLat] = useState<string>(initialLat);
  const [lng, setLng] = useState<string>(initialLng);
  const [isGeocodingAddress, setIsGeocodingAddress] = useState<boolean>(false);
  const [isLocatingUser, setIsLocatingUser] = useState<boolean>(false);
  const [geocodeMessage, setGeocodeMessage] = useState<{ type: "success" | "warning"; text: string } | null>(null);
  const [showManualCoords, setShowManualCoords] = useState<boolean>(false);

  // Buscador de direcciones en vivo (Nominatim)
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);
  const [showResults, setShowResults] = useState<boolean>(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const currentProvince =
    SPANISH_PROVINCES.find((p) => p.id === selectedProvinceId) || null;

  const isSpain = selectedCountry === "España";

  // Calcular la ciudad efectiva final
  const effectiveCity = useMemo(() => {
    if (isSpain) {
      return selectedMunicipality ? formatCityCountry(selectedMunicipality, "España") : "";
    }
    const countryName = selectedCountry === "Otro" ? customCountry.trim() : selectedCountry;
    return formatCityCountry(manualCity, countryName);
  }, [isSpain, selectedMunicipality, selectedCountry, customCountry, manualCity]);

  const onLocationChangeRef = useRef(onLocationChange);
  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  // Guarda el último valor emitido al padre para evitar bucles ping-pong al rebotar props
  const lastEmittedRef = useRef<{
    city: string;
    address: string;
    latitude: string;
    longitude: string;
  } | null>(null);

  // Notificar al componente padre solo cuando cambien los valores efectivos
  useEffect(() => {
    const next = {
      city: effectiveCity,
      address,
      latitude: lat,
      longitude: lng,
    };
    const prev = lastEmittedRef.current;
    if (
      prev &&
      prev.city === next.city &&
      prev.address === next.address &&
      prev.latitude === next.latitude &&
      prev.longitude === next.longitude
    ) {
      return;
    }
    lastEmittedRef.current = next;
    onLocationChangeRef.current?.(next);
  }, [effectiveCity, address, lat, lng]);

  // Si cambian las props iniciales desde fuera (ej. por autocompletado de URL de Maps)
  useEffect(() => {
    const last = lastEmittedRef.current;
    const isExternalLat = Boolean(initialLat) && initialLat !== last?.latitude && initialLat !== lat;
    const isExternalLng = Boolean(initialLng) && initialLng !== last?.longitude && initialLng !== lng;
    const isExternalAddr =
      Boolean(initialAddress) && initialAddress !== last?.address && initialAddress !== address;
    const isExternalCity =
      Boolean(initialCity) && initialCity !== last?.city && initialCity !== effectiveCity;

    if (!isExternalLat && !isExternalLng && !isExternalAddr && !isExternalCity) {
      return;
    }

    if (isExternalLat) setLat(initialLat);
    if (isExternalLng) setLng(initialLng);
    if (isExternalAddr) setAddress(initialAddress);

    if (isExternalCity) {
      const parsed = parseCityCountry(initialCity);
      const matched = findCountry(parsed.country);
      if (matched) {
        setSelectedCountry(matched.name);
      } else if (parsed.country && parsed.country !== "España") {
        setSelectedCountry("Otro");
        setCustomCountry(parsed.country);
      } else {
        setSelectedCountry("España");
      }

      if (parsed.country === "España") {
        const match = findSpanishLocation(parsed.city);
        if (match) {
          setSelectedProvinceId(match.province.id);
          setSelectedMunicipality(match.municipality);
        }
      } else {
        setManualCity(parsed.city);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCity, initialAddress, initialLat, initialLng]);

  // Búsqueda en vivo con debounce
  function handleSearchInput(text: string) {
    setSearchQuery(text);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

    if (text.trim().length < 3) {
      setSearchResults([]);
      setShowResults(false);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const parsedLat = lat.trim() ? Number(lat) : NaN;
        const parsedLng = lng.trim() ? Number(lng) : NaN;
        const hasBias = Number.isFinite(parsedLat) && Number.isFinite(parsedLng);
        const lastBias = !hasBias ? readLastGeoBias() : null;
        const results = await searchAddressAction(text, {
          lat: hasBias ? parsedLat : lastBias?.lat,
          lng: hasBias ? parsedLng : lastBias?.lng,
          city: effectiveCity || lastBias?.city || undefined,
          country: selectedCountry !== "Otro" ? selectedCountry : undefined,
        });
        setSearchResults(results);
        setShowResults(true);
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);
  }

  function handleSelectResult(result: GeocodingResult) {
    const cleanName = result.name?.trim();
    const isPoiName = Boolean(cleanName && cleanName !== result.road && (isFoodResult(result) || result.road));

    if (isPoiName && cleanName) {
      onPlaceNameSelect?.(cleanName);
    }
    onPlaceResultSelect?.(result);
    saveLastGeoBias({
      lat: result.latitude,
      lng: result.longitude,
      city: result.city,
    });

    if (result.road) {
      setAddress(result.road);
    } else if (result.name && !isPoiName) {
      setAddress(result.name);
    }

    setLat(result.latitude.toString());
    setLng(result.longitude.toString());

    const resultCountry = (result.country || "").trim();
    const isSpainResult =
      !resultCountry ||
      resultCountry.toLowerCase() === "españa" ||
      resultCountry.toLowerCase() === "spain";

    if (isSpainResult) {
      setSelectedCountry("España");
      const match =
        findSpanishLocation(result.city) ||
        findSpanishLocation(result.province) ||
        findSpanishLocation(result.road) ||
        findSpanishLocation(result.displayName);

      if (match) {
        setSelectedProvinceId(match.province.id);
        setSelectedMunicipality(match.municipality);
      }
    } else {
      // País internacional
      const matched = findCountry(resultCountry);
      if (matched) {
        setSelectedCountry(matched.name);
      } else {
        setSelectedCountry("Otro");
        setCustomCountry(resultCountry);
      }
      setManualCity(result.city || result.province || result.displayName.split(",")[0].trim());
    }

    setSearchQuery(isPoiName && cleanName ? cleanName : result.displayName);
    setShowResults(false);
    setGeocodeMessage(null);
  }

  async function handleGeocodeAddress(addressToSearch?: string) {
    const target = (addressToSearch ?? address).trim();
    if (target.length < 2) return;
    setIsGeocodingAddress(true);
    setGeocodeMessage(null);
    try {
      const fullQuery = effectiveCity ? `${target}, ${effectiveCity}` : target;
      let results = await searchAddressAction(fullQuery);
      if (results.length === 0 && target !== fullQuery) {
        results = await searchAddressAction(target);
      }
      if (results.length > 0) {
        const top = results[0];
        const newLat = top.latitude.toString();
        const newLng = top.longitude.toString();
        setLat(newLat);
        setLng(newLng);
        setGeocodeMessage({
          type: "success",
          text: `${t("location.coords_found")}: ${top.latitude.toFixed(4)}, ${top.longitude.toFixed(4)}`,
        });
        setShowManualCoords(false);
      } else {
        setGeocodeMessage({
          type: "warning",
          text: t("location.coords_not_found"),
        });
        setShowManualCoords(true);
      }
    } catch {
      setGeocodeMessage({
        type: "warning",
        text: t("location.coords_not_found"),
      });
      setShowManualCoords(true);
    } finally {
      setIsGeocodingAddress(false);
    }
  }

  function handleUseMyLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeocodeMessage({ type: "warning", text: t("location.gps_error") });
      return;
    }
    setIsLocatingUser(true);
    setGeocodeMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        saveLastGeoBias({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          city: effectiveCity || undefined,
        });
        setGeocodeMessage({
          type: "success",
          text: `${t("location.coords_found")}: ${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`,
        });
        setShowManualCoords(false);
        setIsLocatingUser(false);
      },
      () => {
        setGeocodeMessage({ type: "warning", text: t("location.gps_error") });
        setIsLocatingUser(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="space-y-3 p-2.5 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
      {/* 1. Buscador inteligente de direcciones con OpenStreetMap / Nominatim */}
      <div className="relative">
        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
          {t("location.search_label")}
        </label>
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchInput(e.target.value)}
            onFocus={() => searchResults.length > 0 && setShowResults(true)}
            placeholder={t("location.search_placeholder")}
            className="w-full px-3 py-2 pl-8 pr-8 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          <span className="material-symbols-outlined text-base text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none leading-none">
            location_on
          </span>
          {isSearching ? (
            <span className="material-symbols-outlined text-base text-amber-500 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2 leading-none">
              progress_activity
            </span>
          ) : (
            searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSearchResults([]);
                  setShowResults(false);
                }}
                aria-label={t("common.clear")}
                className="p-0.5 rounded-full text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer transition inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-sm leading-none">close</span>
              </button>
            )
          )}
        </div>

        {/* Lista desplegable de sugerencias */}
        {showResults && searchResults.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700">
            {searchResults.map((r, i) => {
              const isFood = isFoodResult(r);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSelectResult(r)}
                  className="w-full text-left px-3 py-2 text-xs hover:bg-amber-50 dark:hover:bg-amber-950/30 transition flex items-start gap-2.5 cursor-pointer"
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
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {isFood ? r.name || r.road || r.displayName.split(",")[0] : r.road || r.name || r.displayName.split(",")[0]}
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
                      {r.displayName}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2 y 3. País + Provincia + Municipio (o Ciudad) en una sola fila */}
      <div className={`grid grid-cols-1 gap-2 ${isSpain ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            {t("location.country_label")}
          </label>
          <CountrySelect
            value={selectedCountry}
            onChange={(newCountry) => {
              setSelectedCountry(newCountry);
              if (newCountry === "España") {
                setSelectedProvinceId("granada");
                setSelectedMunicipality("Granada");
              }
            }}
          />
        </div>

        {isSpain ? (
          <>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t("location.province_label")}
              </label>
              <SearchableSelect
                value={selectedProvinceId}
                onChange={(newProvId) => {
                  setSelectedProvinceId(newProvId);
                  const prov = SPANISH_PROVINCES.find((p) => p.id === newProvId);
                  setSelectedMunicipality(
                    prov && prov.municipalities.length > 0 ? prov.municipalities[0] : ""
                  );
                }}
                options={[
                  { value: "", label: "—" },
                  ...SPANISH_PROVINCES.map((p) => ({ value: p.id, label: p.name })),
                ]}
                placeholder="—"
                ariaLabel={t("location.province_label")}
                className="w-full"
                buttonClassName="w-full justify-between !py-2.5 !px-3.5 !rounded-xl !text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 !text-slate-900 dark:!text-slate-100 font-semibold"
              />
            </div>

            <div className={!currentProvince ? "opacity-50 pointer-events-none" : ""}>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t("location.municipality_label")} {currentProvince ? `(${currentProvince.municipalities.length})` : ""}
              </label>
              <SearchableSelect
                value={selectedMunicipality}
                onChange={setSelectedMunicipality}
                options={
                  currentProvince
                    ? currentProvince.municipalities.map((m) => ({ value: m, label: m }))
                    : [{ value: "", label: "—" }]
                }
                placeholder="—"
                ariaLabel={t("location.municipality_label")}
                className="w-full"
                buttonClassName="w-full justify-between !py-2.5 !px-3.5 !rounded-xl !text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 !text-slate-900 dark:!text-slate-100 font-semibold"
              />
            </div>
          </>
        ) : (
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              {t("location.city_label")}
            </label>
            <input
              type="text"
              value={manualCity}
              onChange={(e) => setManualCity(e.target.value)}
              placeholder={t("location.city_placeholder")}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
            />
          </div>
        )}
      </div>

      {/* 4. Dirección / Calle / Zona con geocodificación automática */}
      <div className="space-y-1.5">
        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
          {t("location.address_label")}
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            name="address"
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              setGeocodeMessage(null);
            }}
            onBlur={() => {
              if (address.trim().length >= 3 && (!lat || !lng)) {
                handleGeocodeAddress();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleGeocodeAddress();
              }
            }}
            placeholder={t("location.address_placeholder")}
            className="w-full sm:flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          <button
            type="button"
            onClick={() => handleGeocodeAddress()}
            disabled={isGeocodingAddress || address.trim().length < 2}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold shrink-0 transition disabled:opacity-40 cursor-pointer"
            title={t("location.search_coords_btn")}
          >
            <span className={`material-symbols-outlined text-sm leading-none ${isGeocodingAddress ? "animate-spin" : ""}`}>
              {isGeocodingAddress ? "progress_activity" : "search"}
            </span>
            <span>{isGeocodingAddress ? t("location.searching_coords") : t("location.search_coords_btn")}</span>
          </button>
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={isLocatingUser}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-200/80 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 text-xs font-bold shrink-0 transition disabled:opacity-40 cursor-pointer"
            title={t("location.use_my_location_btn")}
          >
            <span className={`material-symbols-outlined text-sm leading-none ${isLocatingUser ? "animate-spin" : ""}`}>
              {isLocatingUser ? "progress_activity" : "my_location"}
            </span>
            <span>{isLocatingUser ? t("location.locating_btn") : t("location.use_my_location_btn")}</span>
          </button>
        </div>
      </div>

      {/* Mensaje de resultado de geocodificación */}
      {geocodeMessage && (
        <div
          className={`p-2.5 rounded-xl text-xs font-medium flex items-center justify-between ${
            geocodeMessage.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40"
              : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40"
          }`}
        >
          <span>{geocodeMessage.text}</span>
          <button
            type="button"
            onClick={() => setGeocodeMessage(null)}
            className="text-xs opacity-60 hover:opacity-100 cursor-pointer p-1.5 -mr-1 ml-2 shrink-0 leading-none"
          >
            ✕
          </button>
        </div>
      )}

      {/* Coordenadas obligatorias: visores y campos manuales */}
      {!lat || !lng || showManualCoords ? (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm leading-none">location_on</span>
              <span>{t("location.manual_coords_title")}</span>
            </span>
            {lat && lng && (
              <button
                type="button"
                onClick={() => setShowManualCoords(false)}
                className="text-[11px] text-slate-500 dark:text-slate-400 hover:underline cursor-pointer shrink-0"
              >
                ✕ {t("location.hide_coords")}
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                {t("location.lat_label")} *
              </label>
              <input
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="ej. 37.1773"
                required
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                {t("location.lng_label")} *
              </label>
              <input
                type="number"
                step="any"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                placeholder="ej. -3.5986"
                required
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
          </div>
          {(!lat || !lng) && (
            <p className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
              * {t("location.coords_required")}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] text-slate-700 dark:text-slate-300 flex items-center gap-1.5 font-mono min-w-0">
            <span className="material-symbols-outlined text-sm text-orange-600 leading-none shrink-0">public</span>
            <span className="truncate">
              {t("location.coords_label", {
                lat: parseFloat(lat).toFixed(4),
                lng: parseFloat(lng).toFixed(4),
              })}
            </span>
          </p>
          <button
            type="button"
            onClick={() => setShowManualCoords(true)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-xs leading-none">edit</span>
            <span>{t("location.edit_coords")}</span>
          </button>
        </div>
      )}

      {/* Campos ocultos para el FormData del formulario */}
      <input type="hidden" name="city" value={effectiveCity} />
      <input type="hidden" name="latitude" value={lat} />
      <input type="hidden" name="longitude" value={lng} />
    </div>
  );
}
