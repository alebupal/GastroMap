import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { I18nProvider } from "../../src/lib/i18n/client";
import { ThemeProvider } from "../../src/components/theme/ThemeProvider";
import { ToastProvider } from "../../src/components/ui/Toast";
import { AppModeProvider } from "../../src/lib/app-mode";
import {
  extractSharedPlaceParts,
  normalizeServerUrl,
  RUNTIME_MODE_STORAGE_KEY,
  SERVER_URL_STORAGE_KEY,
} from "../../src/lib/app-capabilities";
import { GastroMapLogo } from "../../src/components/ui/GastroMapLogo";
import { SITE_URL, SITE_DISPLAY_URL } from "../../src/lib/site-config";
import type { Messages } from "../../src/lib/i18n/messages";
import androidVersion from "../version.json";
import { navigateAndroidRoute } from "./shims/next/link";
import {
  getLocalProfile,
  hasSavedLocalProfile,
  LOCAL_PROFILE_STORAGE_KEY,
  LOCAL_PROFILE_UPDATED_EVENT,
  saveLocalProfile,
} from "./local/localProfile";
import { initLocalSqlite } from "./local/localSqlite";
import { parseCityCountry } from "../../src/lib/location";

const LocalGastroMapShell = lazy(() => import("./local/LocalGastroMapShell"));

const EMPTY_MESSAGES: Messages = {};
const LOCAL_SQLITE_BOOTSTRAP_KEYS = [
  "gastromap_local_v2_places",
  "gastromap_local_v2_occasions",
  "gastromap_local_v2_tags",
  "gastromap_local_v2_lists",
  "gastromap_local_v2_saved_filters",
  "gastromap_local_v2_dishes",
  "gastromap_local_v2_quick_notes",
  "gastromap_local_v2_trash",
  "gastromap_local_v2_ai_config",
  "gastromap_local_v2_ai_usage",
  "gastromap_local_v2_google_places_key",
  "gastromap_local_v2_google_places_usage",
  "gastromap_local_v2_google_places_limit",
  "gastromap_local_v2_google_places_cache",
  LOCAL_PROFILE_STORAGE_KEY,
];

function ModeSelectorScreen({
  onSelectLocal,
  initialServerUrl,
}: {
  onSelectLocal: () => void;
  initialServerUrl: string;
}) {
  const [urlInput, setUrlInput] = useState(initialServerUrl);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasProfile] = useState(() => hasSavedLocalProfile());
  const [showLocalSetup, setShowLocalSetup] = useState(false);
  const [localName, setLocalName] = useState(() => {
    const p = getLocalProfile();
    return p.name === "Mi Mapa Local" ? "" : p.name;
  });
  const [localUsername, setLocalUsername] = useState(() => {
    const p = getLocalProfile();
    return p.username === "local" ? "" : p.username;
  });
  const [localEmail, setLocalEmail] = useState(() => {
    const p = getLocalProfile();
    return p.email === "local@gastromap.app" ? "" : p.email;
  });

  function handleConfirmLocal(e?: React.FormEvent) {
    if (e) e.preventDefault();
    saveLocalProfile({
      name: localName,
      username: localUsername,
      email: localEmail,
    });
    onSelectLocal();
  }

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = normalizeServerUrl(urlInput);
    if (!normalized) {
      setError("Introduce una URL válida (https://...)");
      return;
    }
    setChecking(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${normalized}/api/health`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) {
        setError("El servidor respondió con error en /api/health.");
        return;
      }
      let data: { app?: unknown; status?: unknown; database?: unknown } | null = null;
      try {
        data = (await res.json()) as { app?: unknown; status?: unknown; database?: unknown };
      } catch {
        data = null;
      }
      const isGastroMap = Boolean(
        data &&
          (data.app === "gastromap" ||
            (data.status === "ok" && data.database === "connected"))
      );
      if (!isGastroMap) {
        setError("Esa URL no corresponde a una instancia de GastroMap.");
        return;
      }
      localStorage.setItem(RUNTIME_MODE_STORAGE_KEY, "server");
      localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
      const bridge = (
        window as unknown as {
          GastroMapMonetization?: { hideBanner?: () => Promise<unknown> };
          GastroMapFiles?: { setAllowedServerHost?: (url: string) => void };
        }
      );
      bridge.GastroMapFiles?.setAllowedServerHost?.(normalized);
      await bridge.GastroMapMonetization?.hideBanner?.();
      window.location.href = normalized;
    } catch {
      setError("No se pudo verificar que sea una instancia de GastroMap. Revisa la URL o tu conexión.");
    } finally {
      clearTimeout(timer);
      setChecking(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#faf8ff] dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center gap-2">
          <GastroMapLogo iconClassName="w-12 h-12" textClassName="text-2xl" />
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            GastroMap
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ¿Cómo quieres empezar? Podrás cambiar de modo en cualquier momento.
          </p>
        </div>

        <div className="w-full p-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-orange-500/70 shadow-sm space-y-3">
          <button
            type="button"
            onClick={() => {
              if (hasProfile && !showLocalSetup) {
                onSelectLocal();
                return;
              }
              setShowLocalSetup((prev) => !prev);
            }}
            className="w-full text-left space-y-2 cursor-pointer"
          >
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300">
              Sin cuenta · Gratis
            </span>
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-orange-600">smartphone</span>
                Modo Local (solo en este móvil)
              </span>
              <span className="material-symbols-outlined text-orange-600 text-lg">
                {showLocalSetup ? "expand_less" : "arrow_forward"}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Tu Mapa Personal 100 % offline en el dispositivo: mapa, filtros, listas, platos y ruleta. Tus datos no salen del móvil.
            </p>
          </button>

          {hasProfile && !showLocalSetup && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400 truncate">
                Perfil guardado: <strong className="text-slate-700 dark:text-slate-200">{getLocalProfile().name}</strong>
              </span>
              <button
                type="button"
                onClick={() => setShowLocalSetup(true)}
                className="font-bold text-orange-600 dark:text-orange-400 hover:underline shrink-0 cursor-pointer"
              >
                Editar datos
              </button>
            </div>
          )}

          {showLocalSetup && (
            <form onSubmit={handleConfirmLocal} className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Personaliza tu perfil local (opcional, solo se guarda en tu móvil):
              </p>
              <input
                type="text"
                value={localName}
                onChange={(e) => setLocalName(e.target.value)}
                placeholder="Tu nombre (ej. Test)"
                className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={localUsername}
                onChange={(e) => setLocalUsername(e.target.value)}
                placeholder="@usuario (ej. test_fodie)"
                className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="email"
                value={localEmail}
                onChange={(e) => setLocalEmail(e.target.value)}
                placeholder="Correo opcional (solo local)"
                className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs transition cursor-pointer"
              >
                Empezar en Modo Local
              </button>
            </form>
          )}
        </div>

        <form
          onSubmit={handleConnect}
          className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3"
        >
          <div className="space-y-1.5">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              Docker · Sin anuncios
            </span>
            <div className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-slate-600 dark:text-slate-300">dns</span>
              Conectar a mi servidor
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ideal para grupos privados, votaciones/encuestas en vivo, comentarios y guías públicas.
            </p>
          </div>
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://tu-gastromap.tudominio.com"
            className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
            required
          />
          <button
            type="button"
            onClick={() => {
              setError(null);
              setUrlInput("https://demo.gastromap.duckdns.org");
            }}
            className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
          >
            Usar servidor demo público
          </button>
          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
          <button
            type="submit"
            disabled={checking}
            className="w-full py-2.5 px-4 rounded-2xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer disabled:opacity-60"
          >
            {checking ? "Comprobando servidor..." : "Probar y conectar"}
          </button>
          <p className="pt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            ¿No tienes servidor propio? No hace falta Docker: usa el{" "}
            <strong className="text-slate-700 dark:text-slate-200">Modo Local</strong> de arriba o
            mira cómo desplegar el tuyo en{" "}
            <a
              href={SITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-orange-600 dark:text-orange-400 hover:underline"
            >
              {SITE_DISPLAY_URL} ↗
            </a>
            .
          </p>
        </form>

        <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
          Podrás cambiar entre Modo Local y Servidor cuando quieras con un solo toque.
        </p>
      </div>
    </div>
  );
}

class AndroidErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; onReset: () => void }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || "Error inesperado" };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#faf8ff] dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center gap-4">
          <GastroMapLogo iconClassName="w-11 h-11" textClassName="text-2xl" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Algo ha fallado al cargar esta vista
          </p>
          <p className="text-xs text-slate-500 max-w-xs">{this.state.message}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: "" });
              this.props.onReset();
            }}
            className="px-4 py-2 rounded-full bg-orange-600 text-white text-xs font-bold"
          >
            Volver al inicio
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const savedServerUrl = (() => {
    try {
      return localStorage.getItem(SERVER_URL_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  })();

  const [selectedMode, setSelectedMode] = useState<"selector" | "local" | "connecting">(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("switchMode") === "1") {
        localStorage.removeItem(RUNTIME_MODE_STORAGE_KEY);
        return "selector";
      }
      const m = localStorage.getItem(RUNTIME_MODE_STORAGE_KEY);
      if (m === "local") return "local";
      if (m === "server" && localStorage.getItem(SERVER_URL_STORAGE_KEY)) return "connecting";
      return "selector";
    } catch {
      return "selector";
    }
  });

  useEffect(() => {
    if (selectedMode !== "connecting" || !savedServerUrl) return;
    const w = window as unknown as {
      __gastromapPendingDeepLink?: string;
      __gastromapPendingShare?: string;
    };
    if (w.__gastromapPendingDeepLink || w.__gastromapPendingShare) return;
    let cancelled = false;
    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), 3500);
    const navTimer = setTimeout(() => {
      fetch(`${savedServerUrl}/api/health`, {
        mode: "no-cors",
        signal: controller.signal,
      })
        .then(() => {
          if (!cancelled) {
            (
              window as unknown as {
                GastroMapFiles?: { setAllowedServerHost?: (url: string) => void };
              }
            ).GastroMapFiles?.setAllowedServerHost?.(savedServerUrl);
            window.location.replace(savedServerUrl);
          }
        })
        .catch(() => {
          if (cancelled) return;
          try {
            localStorage.removeItem(RUNTIME_MODE_STORAGE_KEY);
          } catch {
            /* Ignorar */
          }
          setSelectedMode("selector");
        });
    }, 900);

    return () => {
      cancelled = true;
      clearTimeout(abortTimer);
      clearTimeout(navTimer);
      controller.abort();
    };
  }, [selectedMode, savedServerUrl]);

  const locale = useMemo(() => {
    try {
      const saved = localStorage.getItem("gastromap_locale");
      if (saved === "en" || saved === "es") return saved;
    } catch {
      /* Ignorar */
    }
    return navigator.language?.startsWith("en") ? "en" : "es";
  }, []);

  useEffect(() => {
    let active = true;
    void initLocalSqlite(LOCAL_SQLITE_BOOTSTRAP_KEYS).then(() => {
      if (active) {
        window.dispatchEvent(new Event("gastromap:local-updated"));
        window.dispatchEvent(new CustomEvent(LOCAL_PROFILE_UPDATED_EVENT));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const bridge = (
      window as unknown as {
        GastroMapMonetization?: {
          bootstrap?: () => Promise<unknown>;
          hideBanner?: () => Promise<unknown>;
        };
      }
    ).GastroMapMonetization;
    if (selectedMode === "local") {
      void bridge?.bootstrap?.();
    } else {
      void bridge?.hideBanner?.();
    }
  }, [selectedMode]);

  useEffect(() => {
    const processSharedText = (rawText?: string | null) => {
      const text = rawText?.trim();
      if (!text) return;
      try {
        const mode = localStorage.getItem(RUNTIME_MODE_STORAGE_KEY);
        const srv = localStorage.getItem(SERVER_URL_STORAGE_KEY);
        if (mode === "server" && srv) {
          (
            window as unknown as {
              GastroMapFiles?: { setAllowedServerHost?: (url: string) => void };
            }
          ).GastroMapFiles?.setAllowedServerHost?.(srv);
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = `${srv}/new?url=${encodeURIComponent(text)}`;
          return;
        }
        localStorage.setItem(RUNTIME_MODE_STORAGE_KEY, "local");
      } catch {
        /* Ignorar */
      }
      setSelectedMode("local");
      const parts = extractSharedPlaceParts(text);
      const search = new URLSearchParams();
      if (parts.url) {
        search.set("url", parts.url);
        if (parts.title) search.set("title", parts.title);
      } else {
        search.set("quickNote", "1");
        search.set("quickText", text);
        if (parts.title) search.set("title", parts.title);
      }
      setTimeout(() => {
        navigateAndroidRoute(`/new?${search.toString()}`);
      }, 80);
    };

    const processDeepLink = async (rawUrl?: string | null) => {
      const urlStr = rawUrl?.trim();
      if (!urlStr || !urlStr.toLowerCase().startsWith("gastromap://")) return;
      try {
        const parsed = new URL(urlStr);
        const host = parsed.hostname.toLowerCase();
        if (host !== "import" && host !== "import-json") return;
        let listPayload: unknown = null;

        if (host === "import-json") {
          const b64 = new URLSearchParams(parsed.hash.replace(/^#/, "")).get("b64");
          if (b64) {
            const norm = b64.replace(/-/g, "+").replace(/_/g, "/");
            const padded = norm + "=".repeat((4 - (norm.length % 4)) % 4);
            const binary = atob(padded);
            const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
            const jsonText = new TextDecoder().decode(bytes);
            listPayload = JSON.parse(jsonText);
          }
        } else {
          const rawHashList = new URLSearchParams(parsed.hash.replace(/^#/, "")).get("list");
          const hashList = rawHashList ? rawHashList.replace(/^list=/i, "").trim() : null;
          const srcUrl = parsed.searchParams.get("src");

          if (hashList) {
            const { decodeGastromapHash } = await import("../../src/lib/gastromap-format");
            listPayload = decodeGastromapHash(hashList);
          } else if (srcUrl && srcUrl.startsWith("https://")) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 12000);
            try {
              const res = await fetch(srcUrl, { cache: "no-store", signal: controller.signal });
              if (res.ok) listPayload = await res.json();
            } finally {
              clearTimeout(timer);
            }
          }
        }

        if (!listPayload || typeof listPayload !== "object") return;
        const data = listPayload as {
          title?: string;
          places?: Array<{
            name?: string;
            city?: string;
            address?: string;
            priceRange?: string;
            note?: string;
            notes?: string;
            latitude?: number | null;
            longitude?: number | null;
            googleMapsUrl?: string | null;
            tags?: string[];
            occasions?: string[];
          }>;
        };
        if (!Array.isArray(data.places) || data.places.length === 0) return;
        localStorage.setItem(RUNTIME_MODE_STORAGE_KEY, "local");
        setSelectedMode("local");
        const {
          getLocalPlaces,
          saveLocalPlaces,
          getLocalLists,
          saveLocalLists,
          getLocalOccasions,
          getLocalTags,
          saveLocalTags,
          newLocalId,
          emitLocalUpdate,
        } = await import("./local/localStore");
        const occList = getLocalOccasions();
        const occByName = new Map(occList.map((o) => [o.name.toLowerCase(), o.id]));
        const currentPlaces = getLocalPlaces();
        const currentTags = getLocalTags();
        const tagSet = new Set(currentTags.map((t) => t.name.toLowerCase()));
        const createdIds: string[] = [];
        const newPlaces = [...currentPlaces];
        const newTags = [...currentTags];
        const existingByUrl = new Map<string, string>();
        const existingByNameCity = new Map<string, string>();
        for (const p of currentPlaces) {
          if (p.googleMapsUrl) existingByUrl.set(p.googleMapsUrl.trim().toLowerCase(), p.id);
          existingByNameCity.set(
            `${p.name.trim().toLowerCase()}::${(p.city || "").trim().toLowerCase()}`,
            p.id
          );
        }
        let importedCount = 0;
        let reusedCount = 0;
        const now = new Date();
        for (const item of data.places.slice(0, 200)) {
          const name = String(item.name || "").trim();
          if (!name) continue;
          const city = String(item.city || "").trim() || "Sin ciudad";
          const mapsKey = item.googleMapsUrl ? String(item.googleMapsUrl).trim().toLowerCase() : "";
          const nameCityKey = `${name.toLowerCase()}::${city.toLowerCase()}`;
          const existingId =
            (mapsKey && existingByUrl.get(mapsKey)) || existingByNameCity.get(nameCityKey);
          if (existingId) {
            createdIds.push(existingId);
            reusedCount++;
            continue;
          }
          const occasionIds = Array.isArray(item.occasions)
            ? item.occasions
                .map((oc) => occByName.get(String(oc).toLowerCase()))
                .filter((id): id is string => Boolean(id))
            : [];
          const tags = Array.isArray(item.tags)
            ? item.tags.map((tg) => String(tg).trim().replace(/^#/, "")).filter(Boolean)
            : [];
          for (const tg of tags) {
            if (!tagSet.has(tg.toLowerCase())) {
              tagSet.add(tg.toLowerCase());
              newTags.push({ id: newLocalId(), name: tg });
            }
          }
          const placeId = newLocalId();
          const itemAddress = item.address ? String(item.address).trim() : null;
          const inferredCountry = parseCityCountry(city, itemAddress).country || "";
          newPlaces.unshift({
            id: placeId,
            name,
            city,
            country: inferredCountry,
            address: itemAddress,
            priceRange: item.priceRange ? String(item.priceRange).trim() : "???",
            latitude: typeof item.latitude === "number" && Number.isFinite(item.latitude) ? item.latitude : 0,
            longitude: typeof item.longitude === "number" && Number.isFinite(item.longitude) ? item.longitude : 0,
            googleMapsUrl: item.googleMapsUrl || "",
            mapsUrlKey: mapsKey || null,
            googlePlaceId: null,
            communityPublished: false,
            isClosed: false,
            notes: item.note || item.notes || null,
            privateNotes: null,
            isFavorite: false,
            personalStatus: "pending",
            rating: null,
            createdById: "local-user",
            createdByName: "Yo (Local)",
            createdByUsername: "local",
            groupId: null,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            occasions: occasionIds,
            tags,
            extraLocations: [],
            commentsCount: 0,
            dishes: [],
            canEdit: true,
            canDelete: true,
          } as unknown as Parameters<typeof saveLocalPlaces>[0][number]);
          if (mapsKey) existingByUrl.set(mapsKey, placeId);
          existingByNameCity.set(nameCityKey, placeId);
          createdIds.push(placeId);
          importedCount++;
        }
        if (createdIds.length > 0) {
          if (importedCount > 0) saveLocalPlaces(newPlaces);
          if (newTags.length !== currentTags.length) saveLocalTags(newTags);
          if (data.title) {
            const uniquePlaceIds = Array.from(new Set(createdIds));
            const lists = getLocalLists();
            lists.unshift({
              id: newLocalId(),
              groupId: null,
              name: String(data.title).trim().slice(0, 80),
              description: null,
              icon: "list",
              isPublic: false,
              shareSlug: null,
              isAuto: false,
              filterCriteria: null,
              placesCount: uniquePlaceIds.length,
              placeIds: uniquePlaceIds,
              canManage: true,
              createdAt: now,
              updatedAt: now,
              items: uniquePlaceIds.map((pid, idx) => ({
                placeId: pid,
                position: idx,
                dayLabel: null,
                stopNote: null,
                addedAt: now.toISOString(),
              })),
            });
            saveLocalLists(lists);
          }
          emitLocalUpdate();
          const summaryParts: string[] = [];
          if (importedCount > 0) summaryParts.push(`${importedCount} nuevos`);
          if (reusedCount > 0) summaryParts.push(`${reusedCount} ya existentes`);
          const listTitle = String(data.title || "Importada").trim();
          navigateAndroidRoute("/");
          setTimeout(() => {
            window.alert(
              `Lista "${listTitle}" importada (${summaryParts.join(", ")}).`
            );
          }, 250);
          return;
        }
        navigateAndroidRoute("/");
      } catch {
        /* Ignorar enlace inválido */
      }
    };

    const win = window as unknown as {
      __gastromapPendingShare?: string;
      __gastromapPendingDeepLink?: string;
      GastroMapFiles?: {
        consumePendingShare?: () => string;
        consumePendingDeepLink?: () => string;
      };
    };
    const nativeShare = win.GastroMapFiles?.consumePendingShare?.();
    const initialShare = win.__gastromapPendingShare || nativeShare || "";
    if (initialShare) {
      delete win.__gastromapPendingShare;
      processSharedText(initialShare);
    }
    const nativeDeepLink = win.GastroMapFiles?.consumePendingDeepLink?.();
    const initialDeepLink = win.__gastromapPendingDeepLink || nativeDeepLink || "";
    if (initialDeepLink) {
      delete win.__gastromapPendingDeepLink;
      void processDeepLink(initialDeepLink);
    }

    const onShareEvent = (e: Event) => {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text;
      // Consumir en nativo para evitar que onPageFinished vuelva a dispararlo
      win.GastroMapFiles?.consumePendingShare?.();
      delete win.__gastromapPendingShare;
      processSharedText(text);
    };
    const onDeepLinkEvent = (e: Event) => {
      const url = (e as CustomEvent<{ url?: string }>).detail?.url;
      win.GastroMapFiles?.consumePendingDeepLink?.();
      delete win.__gastromapPendingDeepLink;
      void processDeepLink(url);
    };
    const onStorageError = () => {
      window.alert(
        "El almacenamiento local está lleno. Exporta una copia de seguridad y elimina sitios antiguos antes de seguir guardando."
      );
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      const pendingShare = win.__gastromapPendingShare || win.GastroMapFiles?.consumePendingShare?.() || "";
      if (pendingShare) {
        delete win.__gastromapPendingShare;
        processSharedText(pendingShare);
      }
      const pendingLink = win.__gastromapPendingDeepLink || win.GastroMapFiles?.consumePendingDeepLink?.() || "";
      if (pendingLink) {
        delete win.__gastromapPendingDeepLink;
        void processDeepLink(pendingLink);
      }
    };
    window.addEventListener("gastromap:share-received", onShareEvent);
    window.addEventListener("gastromap:deep-link", onDeepLinkEvent);
    window.addEventListener("gastromap:local-storage-error", onStorageError);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("gastromap:share-received", onShareEvent);
      window.removeEventListener("gastromap:deep-link", onDeepLinkEvent);
      window.removeEventListener("gastromap:local-storage-error", onStorageError);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return (
    <I18nProvider locale={locale} messages={EMPTY_MESSAGES}>
      <ThemeProvider>
        <AppModeProvider initialMode="local">
          <ToastProvider>
            {selectedMode === "connecting" ? (
              <div className="min-h-screen bg-[#faf8ff] dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center gap-3">
                <GastroMapLogo iconClassName="w-12 h-12" textClassName="text-2xl" />
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Conectando con tu servidor GastroMap…
                </p>
              </div>
            ) : selectedMode === "selector" ? (
              <ModeSelectorScreen
                initialServerUrl={savedServerUrl}
                onSelectLocal={() => {
                  try {
                    localStorage.setItem(RUNTIME_MODE_STORAGE_KEY, "local");
                  } catch {
                    /* Ignorar */
                  }
                  setSelectedMode("local");
                }}
              />
            ) : (
              <AndroidErrorBoundary onReset={() => navigateAndroidRoute("/")}>
                <Suspense
                  fallback={
                    <div className="min-h-screen bg-[#faf8ff] dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center gap-3">
                      <GastroMapLogo iconClassName="w-12 h-12" textClassName="text-2xl" />
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Cargando tu mapa gastronómico…
                      </p>
                    </div>
                  }
                >
                  <LocalGastroMapShell
                    locale={locale}
                    onSwitchMode={() => {
                      try {
                        localStorage.removeItem(RUNTIME_MODE_STORAGE_KEY);
                      } catch {
                        /* Ignorar */
                      }
                      setSelectedMode("selector");
                    }}
                  />
                </Suspense>
              </AndroidErrorBoundary>
            )}
          </ToastProvider>
        </AppModeProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
