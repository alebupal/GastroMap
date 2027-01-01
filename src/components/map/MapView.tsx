"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  createPlaceMarkerIcon,
  createClusterMarkerIcon,
  createUserLocationIcon,
  type PinPersonalBadge,
} from "@/lib/map-icons";
import { linkifyHtml } from "@/components/ui/LinkifiedText";
import { useT } from "@/lib/i18n/client";
import { useTheme } from "@/components/theme/ThemeProvider";
import type { PlaceWithDetails } from "@/lib/actions/places";
import { resolveMapFocusTarget } from "@/lib/map-focus";

function getPersonalBadge(place: PlaceWithDetails): PinPersonalBadge {
  if (place.isFavorite) return "favorite";
  if (place.personalStatus === "visited") return "visited";
  if (place.personalStatus === "pending") return "pending";
  return null;
}

interface MapViewProps {
  places: PlaceWithDetails[];
  selectedPlaceId?: string | null;
  focusedMapTarget?: { key: string; nonce: number } | null;
  hoveredPlaceId?: string | null;
  onSelectPlace?: (placeId: string | null) => void;
  userLocation?: { latitude: number; longitude: number } | null;
  radiusKm?: number | null;
  occasionMap?: Record<string, { name: string; icon: string }>;
  className?: string;
  isFiltered?: boolean;
  onSearchInBounds?: (bounds: { north: number; south: number; east: number; west: number }) => void;
  hasBoundsFilter?: boolean;
  onClearBoundsFilter?: () => void;
  customPoint?: { latitude: number; longitude: number } | null;
  onPickPoint?: (point: { latitude: number; longitude: number } | null) => void;
  routePoints?: Array<[number, number]>;
}

const SPAIN_CENTER: [number, number] = [40.4168, -3.7038];
const SPAIN_DEFAULT_ZOOM = 6;

const PRICE_RANGE_LABELS: Record<string, string> = {
  "€": "< 20 €",
  "€€": "20-30 €",
  "€€€": "30-40 €",
  "€€€€": "> 40 €",
  "???": "???",
};

const PRICE_RANGE_POPUP_STYLES: Record<string, { bg: string; color: string }> = {
  "€": { bg: "#d1fae5", color: "#065f46" },
  "€€": { bg: "#ccfbf1", color: "#115e59" },
  "€€€": { bg: "#fef3c7", color: "#92400e" },
  "€€€€": { bg: "#f3e8ff", color: "#6b21a8" },
  "???": { bg: "#f1f5f9", color: "#475569" },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Función auxiliar para construir el contenido HTML enriquecido del popup estilo Stitch
function getPlacePopupHtml(
  place: PlaceWithDetails,
  lat: number,
  lng: number,
  labels: { visited: string; pending: string; unexplored: string; openInMaps: string },
  branchOverride?: { city?: string | null; address?: string | null }
) {
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
  const rawInitials =
    place.name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0))
      .slice(0, 2)
      .join("")
      .toUpperCase() || "🍴";

  const safeInitials = escapeHtml(rawInitials);
  const safeName = escapeHtml(place.name);
  const safePriceLabel = escapeHtml(PRICE_RANGE_LABELS[place.priceRange] || place.priceRange);
  const priceStyle = PRICE_RANGE_POPUP_STYLES[place.priceRange] || PRICE_RANGE_POPUP_STYLES["???"];
  const statusLabel = escapeHtml(
    place.personalStatus === "visited"
      ? `✅ ${labels.visited}`
      : place.personalStatus === "pending"
      ? `🕒 ${labels.pending}`
      : `✨ ${labels.unexplored}`
  );
  const safeOpenInMaps = escapeHtml(labels.openInMaps);

  const displayCity = branchOverride?.city !== undefined ? branchOverride.city : place.city;
  const displayAddress =
    branchOverride?.address !== undefined ? branchOverride.address : place.address;
  const safeCity = displayCity ? escapeHtml(displayCity) : "";
  const safeAddress = displayAddress ? escapeHtml(displayAddress) : "";

  return `
    <div style="padding: 10px 12px; min-width: 210px; max-width: 250px; font-family: 'Plus Jakarta Sans', system-ui, sans-serif;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="width: 24px; height: 24px; border-radius: 8px; background: #ffdbce; color: #370e00; font-weight: 800; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 1px 2px rgba(0,0,0,0.06);">${safeInitials}</span>
          <strong style="font-size: 13px; color: var(--foreground); font-weight: 700; line-height: 1.2;">${safeName}</strong>
        </div>
        <span style="font-size: 10px; font-weight: 700; color: ${priceStyle.color}; background: ${priceStyle.bg}; padding: 1px 6px; border-radius: 9999px; white-space: nowrap;">${safePriceLabel}</span>
      </div>
      ${
        safeCity || safeAddress
          ? `<p style="margin: 4px 0 0 0; font-size: 11px; opacity: 0.78;">📍 ${safeCity}${
              safeCity && safeAddress ? " • " : ""
            }${safeAddress}</p>`
          : ""
      }
      ${
        place.notes
          ? `<p style="margin: 6px 0 0 0; font-size: 11px; opacity: 0.85; font-style: italic; background: rgba(148,163,184,0.14); padding: 4px 6px; border-radius: 6px;">«${linkifyHtml(place.notes)}»</p>`
          : ""
      }
      <div style="margin-top: 8px; padding-top: 6px; border-top: 1px solid rgba(148,163,184,0.25); display: flex; align-items: center; justify-content: space-between; font-size: 10px;">
        <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" style="color: #ea580c; font-weight: 700; text-decoration: none;">
          ${safeOpenInMaps}
        </a>
        <span style="background: #ffddb8; color: #684000; font-weight: 700; padding: 2px 6px; border-radius: 9999px;">${statusLabel}</span>
      </div>
    </div>
  `;
}

export default function MapView({
  places,
  selectedPlaceId,
  focusedMapTarget = null,
  hoveredPlaceId = null,
  onSelectPlace,
  userLocation,
  radiusKm,
  occasionMap = {},
  className = "w-full h-[60vh] sm:h-[500px]",
  isFiltered = false,
  onSearchInBounds,
  hasBoundsFilter = false,
  onClearBoundsFilter,
  customPoint = null,
  onPickPoint,
  routePoints,
}: MapViewProps) {
  const { t } = useT();
  const { theme } = useTheme();
  const hydratedLayerRef = useRef(false);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const markerMetaRef = useRef<Map<string, string>>(new Map());
  const clusterMarkersRef = useRef<L.Marker[]>([]);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const customPointMarkerRef = useRef<L.Marker | null>(null);
  const radiusCircleRef = useRef<L.Circle | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const hasInitializedBoundsRef = useRef(false);
  const lastCenteredIdRef = useRef<string | null>(null);
  const prevHoveredIdRef = useRef<string | null>(null);
  const lastBoundsKeyRef = useRef<string>("");
  const onSelectPlaceRef = useRef(onSelectPlace);
  const onPickPointRef = useRef(onPickPoint);
  const pickPointModeRef = useRef(false);
  const isProgrammaticMoveRef = useRef(true);
  const [mapMovedByUser, setMapMovedByUser] = useState(false);
  const [tileStyle, setTileStyle] = useState<"osm" | "dark" | "satellite">("osm");
  const prevTileStyleRef = useRef<"osm" | "dark" | "satellite">("osm");
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pickPointMode, setPickPointMode] = useState(false);
  const [mapUnlocked, setMapUnlocked] = useState(false);

  useEffect(() => {
    onSelectPlaceRef.current = onSelectPlace;
  }, [onSelectPlace]);

  useEffect(() => {
    onPickPointRef.current = onPickPoint;
  }, [onPickPoint]);

  useEffect(() => {
    pickPointModeRef.current = pickPointMode;
  }, [pickPointMode]);

  // 1. Inicialización única del mapa Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    // Centro inicial: coordenadas del usuario si existen o España por defecto
    const initialCenter: [number, number] = userLocation
      ? [userLocation.latitude, userLocation.longitude]
      : SPAIN_CENTER;
    const initialZoom = userLocation ? 14 : SPAIN_DEFAULT_ZOOM;

    const isMobileViewport = typeof window !== "undefined" && window.innerWidth < 1024;
    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      minZoom: 2,
      worldCopyJump: true,
      zoomControl: true,
      attributionControl: false,
      dragging: !isMobileViewport,
      touchZoom: !isMobileViewport,
      scrollWheelZoom: !isMobileViewport,
    });

    // Capa de tiles: OpenStreetMap oficial 100% gratuito y sin claves
    tileLayerRef.current = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      subdomains: "abc",
    }).addTo(map);

    // Atribución discreta
    L.control
      .attribution({
        position: "bottomright",
        prefix: false,
      })
      .addAttribution('&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>')
      .addTo(map);

    mapInstanceRef.current = map;

    // Al pinchar en el fondo del mapa: si está activo el modo "Fijar punto", fija referencia; si no, limpia selección
    map.on("click", (ev: L.LeafletMouseEvent) => {
      if (pickPointModeRef.current && onPickPointRef.current) {
        setPickPointMode(false);
        onPickPointRef.current({ latitude: ev.latlng.lat, longitude: ev.latlng.lng });
        return;
      }
      map.closePopup();
      onSelectPlaceRef.current?.(null);
    });

    const handleUserMove = () => {
      if (!isProgrammaticMoveRef.current) {
        setMapMovedByUser(true);
      }
    };
    map.on("dragend", handleUserMove);
    map.on("zoomend", handleUserMove);

    setTimeout(() => {
      isProgrammaticMoveRef.current = false;
    }, 350);

    // Observador para redimensionamientos del contenedor (ej. cambio pestaña móvil o resize)
    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    if (mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    const markers = markersRef.current;
    return () => {
      resizeObserver.disconnect();
      markers.forEach((marker) => marker.remove());
      markers.clear();
      clusterMarkersRef.current.forEach((cm) => cm.remove());
      clusterMarkersRef.current = [];
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      if (customPointMarkerRef.current) {
        customPointMarkerRef.current.remove();
        customPointMarkerRef.current = null;
      }
      if (radiusCircleRef.current) {
        radiusCircleRef.current.remove();
        radiusCircleRef.current = null;
      }
      if (routePolylineRef.current) {
        routePolylineRef.current.remove();
        routePolylineRef.current = null;
      }
      tileLayerRef.current = null;
      map.remove();
      mapInstanceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydratedLayerRef.current) {
      hydratedLayerRef.current = true;
      try {
        if (localStorage.getItem("gastromap_map_layer") === "satellite") {
          setTileStyle("satellite");
          return;
        }
      } catch {
        // Ignorar errores de almacenamiento
      }
    }
    setTileStyle((prev) => {
      if (prev === "satellite") return prev;
      return theme === "dark" ? "dark" : "osm";
    });
  }, [theme]);

  // 1b. Cambiar capa de teselas (OSM / Oscuro / Satélite) solo cuando cambia el proveedor real
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const prevWasSatellite = prevTileStyleRef.current === "satellite";
    const nextIsSatellite = tileStyle === "satellite";
    prevTileStyleRef.current = tileStyle;

    if (tileLayerRef.current && prevWasSatellite === nextIsSatellite) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }

    if (nextIsSatellite) {
      tileLayerRef.current = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19 }
      ).addTo(map);
    } else {
      tileLayerRef.current = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        { subdomains: "abc", maxZoom: 19 }
      ).addTo(map);
    }
  }, [tileStyle]);

  // 1c. Invalidar tamaño al alternar pantalla completa y cerrar con Esc
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (map) {
      const timer = setTimeout(() => map.invalidateSize(), 60);
      if (isFullscreen) {
        map.dragging.enable();
        map.touchZoom.enable();
        map.scrollWheelZoom.enable();
      } else if (typeof window !== "undefined" && window.innerWidth < 1024 && !mapUnlocked) {
        map.dragging.disable();
        map.touchZoom.disable();
        map.scrollWheelZoom.disable();
      }
      return () => clearTimeout(timer);
    }
  }, [isFullscreen, mapUnlocked]);

  // 1d. Dibujar línea de recorrido cuando se visualiza una ruta / guía ordenada
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (routePolylineRef.current) {
      routePolylineRef.current.remove();
      routePolylineRef.current = null;
    }
    if (!map || !routePoints || routePoints.length < 2) return;

    const poly = L.polyline(routePoints, {
      color: "#ea580c",
      weight: 3.5,
      opacity: 0.8,
      dashArray: "7 7",
    }).addTo(map);
    routePolylineRef.current = poly;

    return () => {
      poly.remove();
      if (routePolylineRef.current === poly) {
        routePolylineRef.current = null;
      }
    };
  }, [routePoints]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  // 2. Actualizar marcador del usuario / punto personalizado y círculo de radio
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (userLocation) {
      const userLatLng: [number, number] = [userLocation.latitude, userLocation.longitude];

      if (!userMarkerRef.current || !map.hasLayer(userMarkerRef.current)) {
        if (userMarkerRef.current) userMarkerRef.current.remove();
        userMarkerRef.current = L.marker(userLatLng, {
          icon: createUserLocationIcon(),
          zIndexOffset: 1000,
        })
          .addTo(map)
          .bindPopup("<div class='p-2 font-semibold text-xs text-blue-600'>📍 Tu ubicación actual</div>");
      } else {
        userMarkerRef.current.setLatLng(userLatLng);
      }
    } else if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (customPoint) {
      const pinLatLng: [number, number] = [customPoint.latitude, customPoint.longitude];
      if (!customPointMarkerRef.current || !map.hasLayer(customPointMarkerRef.current)) {
        if (customPointMarkerRef.current) customPointMarkerRef.current.remove();
        const pinIcon = L.divIcon({
          className: "",
          html: `<div style="width:28px;height:28px;border-radius:9999px;background:#4f46e5;color:#fff;border:3px solid #fff;box-shadow:0 4px 12px rgba(79,70,229,0.45);display:flex;align-items:center;justify-content:center;font-size:14px;">🎯</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        customPointMarkerRef.current = L.marker(pinLatLng, {
          icon: pinIcon,
          zIndexOffset: 1050,
        }).addTo(map);
      } else {
        customPointMarkerRef.current.setLatLng(pinLatLng);
      }
    } else if (customPointMarkerRef.current) {
      customPointMarkerRef.current.remove();
      customPointMarkerRef.current = null;
    }

    const refPoint = customPoint || userLocation;
    if (refPoint && radiusKm && radiusKm > 0) {
      const refLatLng: [number, number] = [refPoint.latitude, refPoint.longitude];
      const radiusMeters = radiusKm * 1000;
      const strokeColor = customPoint ? "#4f46e5" : "#3b82f6";
      if (!radiusCircleRef.current) {
        radiusCircleRef.current = L.circle(refLatLng, {
          radius: radiusMeters,
          color: strokeColor,
          fillColor: strokeColor,
          fillOpacity: 0.1,
          weight: 1.5,
        }).addTo(map);
      } else {
        radiusCircleRef.current.setLatLng(refLatLng);
        radiusCircleRef.current.setRadius(radiusMeters);
        radiusCircleRef.current.setStyle({ color: strokeColor, fillColor: strokeColor });
      }
    } else if (radiusCircleRef.current) {
      radiusCircleRef.current.remove();
      radiusCircleRef.current = null;
    }
  }, [userLocation, customPoint, radiusKm]);

  // 3. Renderizado de marcadores y clustering dinámico por proximidad en pantalla
  const renderMarkersAndClusters = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Limpiar clústeres previos
    clusterMarkersRef.current.forEach((cm) => cm.remove());
    clusterMarkersRef.current = [];

    // Preparar puntos válidos (sede principal + sucursales extra)
    type ValidItem = {
      key: string;
      place: PlaceWithDetails;
      lat: number;
      lng: number;
      city?: string | null;
      address?: string | null;
      isBranch?: boolean;
    };
    const validItems: ValidItem[] = [];
    places.forEach((place) => {
      if (place.latitude != null && place.longitude != null) {
        const lat =
          typeof place.latitude === "number"
            ? place.latitude
            : parseFloat(String(place.latitude));
        const lng =
          typeof place.longitude === "number"
            ? place.longitude
            : parseFloat(String(place.longitude));
        if (!isNaN(lat) && !isNaN(lng)) {
          validItems.push({
            key: place.id,
            place,
            lat,
            lng,
            city: place.city,
            address: place.address,
          });
        }
      }
      if (place.extraLocations && place.extraLocations.length > 0) {
        for (const loc of place.extraLocations) {
          if (loc.latitude == null || loc.longitude == null) continue;
          const bLat =
            typeof loc.latitude === "number" ? loc.latitude : parseFloat(String(loc.latitude));
          const bLng =
            typeof loc.longitude === "number" ? loc.longitude : parseFloat(String(loc.longitude));
          if (!isNaN(bLat) && !isNaN(bLng)) {
            validItems.push({
              key: `${place.id}::loc::${loc.id}`,
              place,
              lat: bLat,
              lng: bLng,
              city: loc.city ?? place.city,
              address: loc.address ?? place.address,
              isBranch: true,
            });
          }
        }
      }
    });

    const zoom = map.getZoom();
    const shouldCluster = zoom < 16 && validItems.length > 1;
    const clusterRadiusPx = 52;

    const singleItems: ValidItem[] = [];
    const clusters: ValidItem[][] = [];

    if (!shouldCluster) {
      singleItems.push(...validItems);
    } else {
      const assigned = new Set<string>();

      // Todas las sedes del sitio seleccionado se muestran individualmente
      if (selectedPlaceId) {
        for (const item of validItems) {
          if (item.place.id === selectedPlaceId) {
            singleItems.push(item);
            assigned.add(item.key);
          }
        }
      }

      // Agrupación espacial por distancia en píxeles de pantalla
      const pointsCache = new Map<string, L.Point>();
      validItems.forEach((item) => {
        if (!assigned.has(item.key)) {
          pointsCache.set(item.key, map.latLngToContainerPoint([item.lat, item.lng]));
        }
      });

      for (const item of validItems) {
        if (assigned.has(item.key)) continue;
        assigned.add(item.key);

        const p1 = pointsCache.get(item.key)!;
        const group: ValidItem[] = [item];

        for (const other of validItems) {
          if (assigned.has(other.key)) continue;
          const p2 = pointsCache.get(other.key)!;
          if (p1.distanceTo(p2) <= clusterRadiusPx) {
            assigned.add(other.key);
            group.push(other);
          }
        }

        if (group.length === 1) {
          singleItems.push(group[0]);
        } else {
          clusters.push(group);
        }
      }
    }

    // Eliminar marcadores individuales que ya no son visibles (por filtro o porque entraron en un clúster)
    const visibleSingleIds = new Set(singleItems.map((i) => i.key));
    markersRef.current.forEach((marker, id) => {
      if (!visibleSingleIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
        markerMetaRef.current.delete(id);
      }
    });

    // Pintar marcadores individuales (evitando recrear SVG/popup si nada cambió)
    singleItems.forEach(({ key, place, lat, lng, city, address, isBranch }) => {
      const latLng: [number, number] = [lat, lng];
      const isSelected = selectedPlaceId === place.id;
      const primaryOccasion = place.occasions[0];
      const occasionInfo = primaryOccasion ? occasionMap[primaryOccasion] : undefined;
      const badge = getPersonalBadge(place);
      const sig = [
        lat,
        lng,
        isSelected ? 1 : 0,
        primaryOccasion || "",
        occasionInfo?.icon || "",
        badge || "",
        place.name,
        place.priceRange,
        place.personalStatus || "",
        place.notes || "",
        city || "",
        address || "",
        isBranch ? 1 : 0,
      ].join("\u001f");

      let marker = markersRef.current.get(key);
      if (marker && map.hasLayer(marker) && markerMetaRef.current.get(key) === sig) {
        return;
      }

      const icon = createPlaceMarkerIcon(primaryOccasion, occasionInfo?.icon, isSelected, badge);
      const popupHtml = getPlacePopupHtml(
        place,
        lat,
        lng,
        {
          visited: t("cards.visited"),
          pending: t("cards.pending"),
          unexplored: t("places.unexplored"),
          openInMaps: t("map.open_in_maps"),
        },
        { city, address }
      );

      const tipEl = document.createElement("span");
      tipEl.textContent =
        isBranch && (address || city) ? `${place.name} (${address || city})` : place.name;

      if (!marker || !map.hasLayer(marker)) {
        if (marker) marker.remove();
        marker = L.marker(latLng, {
          icon,
          zIndexOffset: isSelected ? 500 : 100,
        })
          .addTo(map)
          .bindPopup(popupHtml)
          .bindTooltip(tipEl, {
            direction: "top",
            offset: [0, -34],
            opacity: 0.96,
            className: "gm-map-tooltip",
          })
          .on("click", () => {
            if (typeof window !== "undefined" && window.innerWidth < 1024 && onSelectPlaceRef.current) {
              marker?.closePopup();
            }
            onSelectPlaceRef.current?.(place.id);
          });
        markersRef.current.set(key, marker);
      } else {
        marker.setLatLng(latLng);
        marker.setIcon(icon);
        marker.setZIndexOffset(isSelected ? 500 : 100);
        marker.setPopupContent(popupHtml);
        if (marker.getTooltip()) {
          marker.setTooltipContent(tipEl);
        } else {
          marker.bindTooltip(tipEl, {
            direction: "top",
            offset: [0, -34],
            opacity: 0.96,
            className: "gm-map-tooltip",
          });
        }
      }
      markerMetaRef.current.set(key, sig);
    });

    // Pintar marcadores de clúster
    clusters.forEach((group) => {
      const avgLat = group.reduce((acc, i) => acc + i.lat, 0) / group.length;
      const avgLng = group.reduce((acc, i) => acc + i.lng, 0) / group.length;
      const clusterIcon = createClusterMarkerIcon(group.length);

      const clusterMarker = L.marker([avgLat, avgLng], {
        icon: clusterIcon,
        zIndexOffset: 250,
      })
        .addTo(map)
        .on("click", () => {
          const groupBounds = L.latLngBounds(
            group.map((i) => [i.lat, i.lng] as [number, number])
          );
          if (groupBounds.getNorthEast().equals(groupBounds.getSouthWest())) {
            map.setView([avgLat, avgLng], Math.min(map.getZoom() + 2, 17));
          } else {
            map.fitBounds(groupBounds, { padding: [55, 55], maxZoom: 16 });
          }
        });

      clusterMarkersRef.current.push(clusterMarker);
    });
  }, [places, selectedPlaceId, occasionMap]);

  // 3b. Encuadrar vista inicial y re-renderizar marcadores/clústeres al cambiar datos o zoom
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Si el contenedor no está visible (display: none en móvil), evitar cálculos de tamaño y límites
    const container = map.getContainer();
    if (!container || container.offsetParent === null) return;
    map.invalidateSize();

    // Solo reencuadrar la cámara cuando cambia el conjunto de sitios filtrados (independiente del orden) y no hay punto fijado manualmente
    const sortedIdsKey = places
      .map((p) => p.id)
      .sort()
      .join(",");
    const boundsKey = `${isFiltered ? "1" : "0"}|${userLocation ? `${userLocation.latitude},${userLocation.longitude}` : ""}|${sortedIdsKey}`;
    const shouldUpdateBounds = boundsKey !== lastBoundsKeyRef.current;

    // Si NO hay filtros activos, centrar en España por defecto solo la primera vez
    if (!isFiltered) {
      if (!hasInitializedBoundsRef.current && !userLocation && !selectedPlaceId) {
        map.setView(SPAIN_CENTER, SPAIN_DEFAULT_ZOOM);
        hasInitializedBoundsRef.current = true;
      }
      lastBoundsKeyRef.current = boundsKey;
    } else if (shouldUpdateBounds && !selectedPlaceId && !customPoint) {
      lastBoundsKeyRef.current = boundsKey;
      // Si hay filtros activos (búsqueda, país, ciudad, categorías...), ajustar límites a los resultados
      const bounds: [number, number][] = [];
      if (userLocation) {
        bounds.push([userLocation.latitude, userLocation.longitude]);
      }
      places.forEach((place) => {
        if (place.latitude != null && place.longitude != null) {
          const lat =
            typeof place.latitude === "number"
              ? place.latitude
              : parseFloat(String(place.latitude));
          const lng =
            typeof place.longitude === "number"
              ? place.longitude
              : parseFloat(String(place.longitude));
          if (!isNaN(lat) && !isNaN(lng)) {
            bounds.push([lat, lng]);
          }
        }
        for (const loc of place.extraLocations || []) {
          if (loc.latitude != null && loc.longitude != null) {
            const bLat =
              typeof loc.latitude === "number" ? loc.latitude : parseFloat(String(loc.latitude));
            const bLng =
              typeof loc.longitude === "number" ? loc.longitude : parseFloat(String(loc.longitude));
            if (!isNaN(bLat) && !isNaN(bLng)) {
              bounds.push([bLat, bLng]);
            }
          }
        }
      });

      if (bounds.length > 0) {
        isProgrammaticMoveRef.current = true;
        if (bounds.length === 1) {
          map.setView(bounds[0], 15);
        } else {
          map.fitBounds(L.latLngBounds(bounds), { padding: [40, 40], maxZoom: 16 });
        }
        setTimeout(() => {
          isProgrammaticMoveRef.current = false;
        }, 350);
      }
    }

    renderMarkersAndClusters();

    map.on("zoomend", renderMarkersAndClusters);
    return () => {
      map.off("zoomend", renderMarkersAndClusters);
    };
  }, [places, selectedPlaceId, userLocation, isFiltered, renderMarkersAndClusters]);

  // 4. Centrar cuando cambia la selección externa
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (!selectedPlaceId) {
      lastCenteredIdRef.current = null;
      return;
    }

    const focusSignature = focusedMapTarget
      ? `${selectedPlaceId}@${focusedMapTarget.key}#${focusedMapTarget.nonce}`
      : selectedPlaceId;

    // Evitar volver a volar/centrar el mismo objetivo ya centrado (previene errores en cascada al cambiar favorito o estado)
    if (lastCenteredIdRef.current === focusSignature) return;

    const resolution = resolveMapFocusTarget(places, selectedPlaceId, focusedMapTarget?.key);
    if (!resolution) return;

    // Verificar que el contenedor esté en pantalla y tenga dimensiones mayores a 0 antes de flyTo
    const container = map.getContainer();
    if (!container || container.offsetParent === null) return;

    map.invalidateSize();
    const size = map.getSize();
    if (!size || size.x === 0 || size.y === 0) return;

    lastCenteredIdRef.current = focusSignature;
    if (resolution.mode === "bounds") {
      map.fitBounds(L.latLngBounds(resolution.points), {
        padding: [48, 48],
        maxZoom: 16,
        animate: true,
      });
      return;
    }

    map.flyTo([resolution.lat, resolution.lng], 16, { animate: true, duration: 0.6 });

    const openSelectedPopup = () => {
      if (typeof window !== "undefined" && window.innerWidth < 1024 && onSelectPlaceRef.current) {
        return;
      }
      const marker = markersRef.current.get(resolution.markerKey);
      marker?.openPopup();
    };

    map.once("moveend", openSelectedPopup);
    const timer = setTimeout(openSelectedPopup, 680);

    return () => {
      map.off("moveend", openSelectedPopup);
      clearTimeout(timer);
    };
  }, [selectedPlaceId, focusedMapTarget, places]);

  // 3d. Resaltado ligero al pasar el ratón por una tarjeta (resalta todas las sedes del local)
  useEffect(() => {
    const matchesKey = (key: string, placeId: string) =>
      key === placeId || key.startsWith(`${placeId}::loc::`);

    const prevId = prevHoveredIdRef.current;
    if (prevId && prevId !== hoveredPlaceId) {
      markersRef.current.forEach((marker, key) => {
        if (matchesKey(key, prevId)) {
          marker.getElement()?.classList.remove("gm-pin-hover");
          marker.setZIndexOffset(prevId === selectedPlaceId ? 500 : 100);
        }
      });
    }

    if (hoveredPlaceId) {
      markersRef.current.forEach((marker, key) => {
        if (matchesKey(key, hoveredPlaceId)) {
          marker.getElement()?.classList.add("gm-pin-hover");
          marker.setZIndexOffset(1200);
        }
      });
    }

    prevHoveredIdRef.current = hoveredPlaceId ?? null;

    return () => {
      if (hoveredPlaceId) {
        markersRef.current.forEach((marker, key) => {
          if (matchesKey(key, hoveredPlaceId)) {
            marker.getElement()?.classList.remove("gm-pin-hover");
            marker.setZIndexOffset(hoveredPlaceId === selectedPlaceId ? 500 : 100);
          }
        });
      }
    };
  }, [hoveredPlaceId, selectedPlaceId]);

  function handleFitAllPlaces() {
    const map = mapInstanceRef.current;
    if (!map) return;
    const coords: [number, number][] = [];
    places.forEach((p) => {
      if (p.latitude != null && p.longitude != null) {
        coords.push([p.latitude as number, p.longitude as number]);
      }
      for (const loc of p.extraLocations || []) {
        if (loc.latitude != null && loc.longitude != null) {
          coords.push([loc.latitude as number, loc.longitude as number]);
        }
      }
    });
    if (coords.length === 0) return;
    isProgrammaticMoveRef.current = true;
    setMapMovedByUser(false);
    if (coords.length === 1) {
      map.setView(coords[0], 15);
    } else {
      map.fitBounds(L.latLngBounds(coords), { padding: [40, 40], maxZoom: 16 });
    }
    setTimeout(() => {
      isProgrammaticMoveRef.current = false;
    }, 350);
  }

  function handleCenterUser() {
    const map = mapInstanceRef.current;
    const target = customPoint || userLocation;
    if (!map || !target) return;
    isProgrammaticMoveRef.current = true;
    setMapMovedByUser(false);
    map.setView([target.latitude, target.longitude], 14);
    setTimeout(() => {
      isProgrammaticMoveRef.current = false;
    }, 350);
  }

  return (
    <div
      className={`${
        isFullscreen
          ? "fixed inset-0 z-[1050] w-screen h-[100dvh] bg-slate-950 overflow-hidden"
          : `relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm ${className}`
      } ${tileStyle === "dark" ? "gm-map-dark-tiles" : ""}`}
    >
      <div
        ref={mapContainerRef}
        className="w-full h-full z-0"
        style={pickPointMode ? { cursor: "crosshair" } : undefined}
      />

      {/* Banner activo cuando el usuario está fijando un punto en el mapa */}
      {pickPointMode && (
        <div className="absolute top-14 lg:top-3 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full bg-indigo-600 text-white shadow-lg text-xs font-bold flex items-center gap-2 max-w-[calc(100%-1.5rem)]">
          <span className="material-symbols-outlined text-sm leading-none shrink-0">gps_fixed</span>
          <span className="truncate">{t("map.pick_point_active")}</span>
          <button
            type="button"
            onClick={() => setPickPointMode(false)}
            className="ml-1 opacity-80 hover:opacity-100 cursor-pointer"
            aria-label={t("common.close")}
          >
            ✕
          </button>
        </div>
      )}

      {/* Barra compacta de herramientas en la esquina inferior izquierda (Encajar, Mi ubicación, Capas, Punto, Leyenda, Fullscreen) */}
      <div className="absolute bottom-7 lg:bottom-3 left-3 z-40 flex items-center gap-1.5 flex-wrap max-w-[calc(100%-1.5rem)] lg:max-w-[calc(100%-6rem)]">
        <button
          type="button"
          onClick={handleFitAllPlaces}
          title={t("map.fit_all")}
          aria-label={t("map.fit_all")}
          className="w-9 h-9 rounded-xl bg-white/95 dark:bg-slate-900/95 hover:bg-orange-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 shadow-md flex items-center justify-center transition cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px] leading-none">fit_screen</span>
        </button>

        {(userLocation || customPoint) && (
          <button
            type="button"
            onClick={handleCenterUser}
            title={t("map.center_me")}
            aria-label={t("map.center_me")}
            className="w-9 h-9 rounded-xl bg-white/95 dark:bg-slate-900/95 hover:bg-blue-50 dark:hover:bg-slate-800 text-blue-600 dark:text-blue-400 border border-slate-200/80 dark:border-slate-700 shadow-md flex items-center justify-center transition cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px] leading-none">my_location</span>
          </button>
        )}

        {onPickPoint && (
          <button
            type="button"
            onClick={() => {
              if (customPoint) {
                onPickPoint(null);
                setPickPointMode(false);
              } else {
                setPickPointMode((v) => !v);
              }
            }}
            title={customPoint ? t("map.pick_point_clear") : t("map.pick_point_btn")}
            aria-label={customPoint ? t("map.pick_point_clear") : t("map.pick_point_btn")}
            className={`h-9 px-2.5 rounded-xl border shadow-md flex items-center gap-1 text-[11px] font-bold transition cursor-pointer ${
              customPoint || pickPointMode
                ? "bg-indigo-600 border-indigo-600 text-white"
                : "bg-white/95 dark:bg-slate-900/95 hover:bg-indigo-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700"
            }`}
          >
            <span className="material-symbols-outlined text-[16px] leading-none">gps_fixed</span>
            <span className="hidden sm:inline">
              {customPoint ? t("map.pick_point_clear") : t("map.pick_point_btn")}
            </span>
          </button>
        )}

        {/* Selector de capa */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowLayerMenu((v) => !v);
              setShowLegend(false);
            }}
            title={t("map.layers_title")}
            aria-label={t("map.layers_title")}
            className={`w-9 h-9 rounded-xl border shadow-md flex items-center justify-center transition cursor-pointer ${
              tileStyle === "satellite" ||
              showLayerMenu ||
              (tileStyle === "dark") !== (theme === "dark")
                ? "bg-orange-600 border-orange-600 text-white"
                : "bg-white/95 dark:bg-slate-900/95 hover:bg-orange-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700"
            }`}
          >
            <span className="material-symbols-outlined text-[18px] leading-none">layers</span>
          </button>

          {showLayerMenu && (
            <div className="absolute bottom-10 left-0 w-36 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-1.5 space-y-0.5 z-40">
              {(
                [
                  { id: "osm", label: t("map.layer_osm"), icon: "map" },
                  { id: "dark", label: t("map.layer_dark"), icon: "dark_mode" },
                  { id: "satellite", label: t("map.layer_satellite"), icon: "satellite_alt" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem(
                        "gastromap_map_layer",
                        opt.id === "satellite" ? "satellite" : "auto"
                      );
                    } catch {
                      // Ignorar errores de almacenamiento
                    }
                    setTileStyle(opt.id);
                    setShowLayerMenu(false);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    tileStyle === opt.id
                      ? "bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="material-symbols-outlined text-sm leading-none">{opt.icon}</span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Mini-leyenda de pines */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowLegend((v) => !v);
              setShowLayerMenu(false);
            }}
            title={t("map.legend_title")}
            aria-label={t("map.legend_title")}
            className={`w-9 h-9 rounded-xl border shadow-md flex items-center justify-center transition cursor-pointer ${
              showLegend
                ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900"
                : "bg-white/95 dark:bg-slate-900/95 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700"
            }`}
          >
            <span className="material-symbols-outlined text-[18px] leading-none">help</span>
          </button>

          {showLegend && (
            <div className="absolute bottom-10 left-0 w-44 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-2.5 space-y-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 z-40">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
                <span>⭐ {t("map.legend_favorite")}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0" />
                <span>🕒 {t("map.legend_pending")}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                <span>✅ {t("map.legend_visited")}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400 shrink-0" />
                <span>📍 {t("map.legend_untried")}</span>
              </div>
            </div>
          )}
        </div>

        {/* Pantalla completa */}
        <button
          type="button"
          onClick={() => setIsFullscreen((v) => !v)}
          title={isFullscreen ? t("map.fullscreen_exit") : t("map.fullscreen_enter")}
          aria-label={isFullscreen ? t("map.fullscreen_exit") : t("map.fullscreen_enter")}
          className="w-9 h-9 rounded-xl bg-white/95 dark:bg-slate-900/95 hover:bg-orange-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 shadow-md flex items-center justify-center transition cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px] leading-none">
            {isFullscreen ? "fullscreen_exit" : "fullscreen"}
          </span>
        </button>
      </div>
      {/* Insignia flotante desktop dinámica con recuento real */}
      {(() => {
        const mappedPlaces = places.filter((p) => p.latitude != null && p.longitude != null);
        const uniqueCities = Array.from(
          new Set(
            mappedPlaces
              .map((p) => (p.city ? p.city.split(",")[0].trim() : ""))
              .filter(Boolean)
          )
        );
        const label =
          uniqueCities.length === 1
            ? uniqueCities[0]
            : uniqueCities.length > 1
              ? t("map.cities_count", { count: uniqueCities.length })
              : t("map.on_map");
        return (
          <div className="hidden lg:flex items-center gap-1.5 absolute top-3 right-3 z-30 px-3 py-1 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm shadow-md border border-slate-200/80 dark:border-slate-800/80 text-xs font-bold text-slate-800 dark:text-slate-200 pointer-events-none">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>
              {label}: {mappedPlaces.length}{" "}
              {mappedPlaces.length === 1 ? t("places.locale_single") : t("places.locales_count")}
            </span>
          </div>
        );
      })()}
      {/* Botón flotante «Buscar en esta zona» / «Quitar filtro de zona» */}
      {onSearchInBounds && (mapMovedByUser || hasBoundsFilter) && !showLegend && !showLayerMenu && (
        <div className="absolute bottom-[4.75rem] lg:bottom-auto lg:top-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 max-w-[calc(100%-1.5rem)]">
          {mapMovedByUser && (
            <button
              type="button"
              onClick={() => {
                const map = mapInstanceRef.current;
                if (!map) return;
                const b = map.getBounds();
                setMapMovedByUser(false);
                onSearchInBounds({
                  north: b.getNorth(),
                  south: b.getSouth(),
                  east: b.getEast(),
                  west: b.getWest(),
                });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/95 dark:bg-slate-900/95 hover:bg-orange-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700 shadow-lg text-xs font-extrabold transition active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px] text-orange-600 leading-none">
                search
              </span>
              <span>{t("places.search_this_area")}</span>
            </button>
          )}
          {hasBoundsFilter && onClearBoundsFilter && (
            <button
              type="button"
              onClick={() => {
                setMapMovedByUser(false);
                onClearBoundsFilter();
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-slate-900/90 dark:bg-white/95 text-white dark:text-slate-900 shadow-lg text-xs font-bold transition active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[14px] leading-none">close</span>
              <span>{t("places.clear_area_filter")}</span>
            </button>
          )}
        </div>
      )}
      {/* Botón flotante móvil para alternar entre interactuar con el mapa o hacer scroll vertical */}
      <div className="absolute top-3 right-3 z-30 lg:hidden">
        <button
          type="button"
          onClick={() => {
            if (!mapInstanceRef.current) return;
            const next = !mapUnlocked;
            setMapUnlocked(next);
            if (next) {
              mapInstanceRef.current.dragging.enable();
              mapInstanceRef.current.touchZoom.enable();
              mapInstanceRef.current.scrollWheelZoom.enable();
            } else {
              mapInstanceRef.current.dragging.disable();
              mapInstanceRef.current.touchZoom.disable();
              mapInstanceRef.current.scrollWheelZoom.disable();
            }
          }}
          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold shadow-lg backdrop-blur-md border transition cursor-pointer flex items-center gap-1.5 ${
            mapUnlocked
              ? "bg-slate-900/90 text-white border-slate-700/80"
              : "bg-amber-500 text-slate-950 border-amber-400"
          }`}
        >
          <span>{mapUnlocked ? t("places.unlock_map") : t("places.lock_map")}</span>
        </button>
      </div>
    </div>
  );
}
