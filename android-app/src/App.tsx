import React, { useEffect, useMemo, useState } from "react";
import { I18nProvider } from "../../src/lib/i18n/client";
import esMessages from "../../src/locales/es.json";
import enMessages from "../../src/locales/en.json";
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
import { navigateAndroidRoute } from "./shims/next/link";
import { UserHeader } from "../../src/components/profile/UserHeader";
import { PlacesExplorer } from "../../src/components/places/PlacesExplorer";
import { NewPlaceForm } from "../../src/components/places/NewPlaceForm";
import { MobileBottomNav } from "../../src/components/layout/MobileBottomNav";
import DocsViewer from "../../src/components/docs/DocsViewer";
import documentacionEs from "../../DOCUMENTACION.MD?raw";
import documentationEn from "../../DOCUMENTATION.MD?raw";
import changelogEs from "../../CHANGELOG_ES.MD?raw";
import changelogEn from "../../CHANGELOG.MD?raw";
import readmeEs from "../../README_ES.MD?raw";
import readmeEn from "../../README.MD?raw";

const LOCAL_DOCS = {
  "docs:es": { filename: "DOCUMENTACION.MD", content: documentacionEs },
  "docs:en": { filename: "DOCUMENTATION.MD", content: documentationEn },
  "changelog:es": { filename: "CHANGELOG_ES.MD", content: changelogEs },
  "changelog:en": { filename: "CHANGELOG.MD", content: changelogEn },
  "readme:es": { filename: "README_ES.MD", content: readmeEs },
  "readme:en": { filename: "README.MD", content: readmeEn },
} as const;
import {
  getLocalDishesMap,
  getLocalOccasions,
  getLocalPlaces,
  getLocalSavedFilters,
  getLocalTags,
  seedLocalDemoPlaces,
} from "./local/localStore";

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

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = normalizeServerUrl(urlInput);
    if (!normalized) {
      setError("Introduce una URL válida (https://...)");
      return;
    }
    setChecking(true);
    try {
      let reachable = false;
      try {
        const res = await fetch(`${normalized}/api/health`);
        reachable = res.ok;
      } catch {
        // Fallback no-cors para servidores v0.5.x que aún no envían cabecera CORS en /api/health
        const opaqueRes = await fetch(`${normalized}/api/health`, { mode: "no-cors" });
        reachable = opaqueRes.type === "opaque" || opaqueRes.ok;
      }
      if (!reachable) {
        setError("El servidor respondió con error en /api/health.");
        return;
      }
      localStorage.setItem(RUNTIME_MODE_STORAGE_KEY, "server");
      localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
      window.location.href = normalized;
    } catch {
      setError("No se pudo alcanzar ese servidor. Revisa la URL o tu conexión.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#faf8ff] dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center gap-2">
          <GastroMapLogo size={52} />
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            GastroMap
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ¿Cómo quieres empezar? Podrás cambiar de modo en cualquier momento.
          </p>
        </div>

        <button
          type="button"
          onClick={onSelectLocal}
          className="w-full text-left p-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-orange-500/70 hover:border-orange-600 shadow-sm transition space-y-2 cursor-pointer"
        >
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300">
            Sin cuenta · Gratis
          </span>
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-orange-600">smartphone</span>
              Modo Local (solo en este móvil)
            </span>
            <span className="material-symbols-outlined text-orange-600 text-lg">arrow_forward</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Tu Mapa Personal 100 % offline en el dispositivo: mapa, filtros, listas, platos y ruleta. Tus datos no salen del móvil.
          </p>
        </button>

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
              Conectar a mi servidor Docker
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
        </form>

        <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
          Podrás cambiar entre Modo Local y Servidor cuando quieras con un solo toque.
        </p>
      </div>
    </div>
  );
}

const LAST_BACKUP_COUNT_KEY = "gastromap_local_last_backup_count";
const BACKUP_DISMISSED_COUNT_KEY = "gastromap_local_backup_dismissed_count";

function LocalGastroMapShell({ onSwitchMode }: { onSwitchMode: () => void }) {
  const [route, setRoute] = useState<string>("/");
  const [revision, setRevision] = useState(0);
  const [showSwitchConfirm, setShowSwitchConfirm] = useState(false);
  const [backupDismissedAt, setBackupDismissedAt] = useState<number>(() => {
    try {
      return parseInt(localStorage.getItem(BACKUP_DISMISSED_COUNT_KEY) || "0", 10) || 0;
    } catch {
      return 0;
    }
  });
  const [lastBackupCount, setLastBackupCount] = useState<number>(() => {
    try {
      return parseInt(localStorage.getItem(LAST_BACKUP_COUNT_KEY) || "0", 10) || 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    (window as unknown as { __gastromapAndroidRoute?: string }).__gastromapAndroidRoute = route;
    const onNav = (e: Event) => {
      const href = (e as CustomEvent<{ href?: string }>).detail?.href || "/";
      (window as unknown as { __gastromapAndroidRoute?: string }).__gastromapAndroidRoute = href;
      setRoute(href);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    const onUpdated = () => setRevision((r) => r + 1);
    window.addEventListener("gastromap:android-navigate", onNav);
    window.addEventListener("gastromap:local-updated", onUpdated);
    return () => {
      window.removeEventListener("gastromap:android-navigate", onNav);
      window.removeEventListener("gastromap:local-updated", onUpdated);
    };
  }, [route]);

  useEffect(() => {
    const capApp = (window as unknown as {
      Capacitor?: {
        Plugins?: {
          App?: {
            addListener?: (
              event: "backButton",
              cb: () => void
            ) => Promise<{ remove: () => void }> | { remove: () => void };
          };
        };
      };
    }).Capacitor?.Plugins?.App;
    if (!capApp?.addListener) return;
    const listenerPromise = Promise.resolve(
      capApp.addListener("backButton", () => {
        if (route !== "/") {
          navigateAndroidRoute("/");
        }
      })
    );
    return () => {
      listenerPromise.then((handle) => handle?.remove?.()).catch(() => {});
    };
  }, [route]);

  const places = useMemo(() => getLocalPlaces(), [revision]);
  const occasions = useMemo(() => getLocalOccasions(), [revision]);
  const tags = useMemo(() => {
    const rawTags = getLocalTags();
    return rawTags.map((t) => ({
      ...t,
      placesCount: places.filter((p) => p.tags.includes(t.name)).length,
    }));
  }, [places, revision]);
  const savedFilters = useMemo(() => getLocalSavedFilters(), [revision]);

  const occasionMap = useMemo(() => {
    const map: Record<string, { name: string; icon: string }> = {};
    for (const o of occasions) {
      map[o.id] = { name: o.name, icon: o.icon };
    }
    return map;
  }, [occasions]);

  const occasionsList = useMemo(
    () =>
      occasions.map((o) => ({
        ...o,
        placesCount: places.filter((p) => p.occasions.includes(o.id)).length,
      })),
    [occasions, places]
  );

  const pathname = route.split("?")[0];
  const query = route.includes("?") ? new URLSearchParams(route.slice(route.indexOf("?") + 1)) : null;

  useEffect(() => {
    const onSwitchReq = () => {
      if (places.length > 0) {
        setShowSwitchConfirm(true);
      } else {
        onSwitchMode();
      }
    };
    window.addEventListener("gastromap:request-switch-mode", onSwitchReq);
    return () => {
      window.removeEventListener("gastromap:request-switch-mode", onSwitchReq);
    };
  }, [places.length, onSwitchMode]);

  async function handleExportLocalJson() {
    const dishesMap = getLocalDishesMap();
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      source: "gastromap-android-local",
      places: places.map((p) => ({
        name: p.name,
        city: p.city,
        country: p.country,
        address: p.address,
        latitude: p.latitude,
        longitude: p.longitude,
        priceRange: p.priceRange,
        googleMapsUrl: p.googleMapsUrl,
        occasions: p.occasions,
        tags: p.tags,
        personalStatus: p.personalStatus ?? "pending",
        rating: p.rating ?? null,
        isFavorite: Boolean(p.isFavorite),
        notes: p.privateNotes ?? null,
        dishes: (dishesMap[p.id] ?? p.dishes ?? []).map((d) => ({
          name: d.name,
          votesCount: d.votesCount ?? 1,
        })),
      })),
    };
    const jsonText = JSON.stringify(payload, null, 2);
    const fileName = `gastromap-local-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([jsonText], { type: "application/json" });

    let shared = false;
    try {
      if (typeof File !== "undefined" && typeof navigator !== "undefined" && navigator.share) {
        const file = new File([blob], fileName, { type: "application/json" });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: "Copia de seguridad GastroMap",
            text: `Backup local con ${places.length} sitios de GastroMap`,
          });
          shared = true;
        }
      }
    } catch (err) {
      // Si el usuario cancela el sheet nativo, no forzamos descarga duplicada
      if ((err as { name?: string })?.name === "AbortError") {
        shared = true;
      }
    }

    if (!shared) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }

    try {
      localStorage.setItem(LAST_BACKUP_COUNT_KEY, String(places.length));
    } catch {
      /* Ignorar */
    }
    setLastBackupCount(places.length);
  }

  const shouldShowBackupReminder =
    pathname !== "/new" &&
    pathname !== "/docs" &&
    places.length >= 5 &&
    places.length - lastBackupCount >= 5 &&
    places.length !== backupDismissedAt;

  return (
    <div className="min-h-screen flex flex-col bg-[#faf8ff] dark:bg-slate-950 pb-20 lg:pb-6">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6">
        <UserHeader
          currentUser={{
            id: "local-user",
            username: "local",
            name: "Mi Mapa Local",
            email: "local@gastromap.app",
            role: "user",
            locale: "es",
          }}
          workspace={{
            mode: "personal",
            groupId: null,
            groupName: "Mi Mapa Personal (Local)",
            groupIcon: "📱",
            role: null,
            group: null,
            isSpaceAdmin: false,
            myGroups: [],
          }}
          exploreListsEnabled={false}
        />
        <div className="mt-1.5 flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
            <span className="w-2 h-2 rounded-full bg-orange-500" aria-hidden="true" />
            Modo Local (offline en este móvil)
          </span>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("gastromap:request-switch-mode"))}
            className="inline-flex items-center gap-1 font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-sm leading-none">swap_horiz</span>
            <span>Cambiar a servidor</span>
          </button>
        </div>
      </div>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 pt-3">
        {shouldShowBackupReminder && (
          <div className="mb-3 p-3 rounded-2xl bg-sky-50/90 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/50 flex flex-wrap items-center justify-between gap-2.5">
            <p className="text-xs font-semibold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base leading-none text-sky-600 dark:text-sky-400">
                cloud_upload
              </span>
              <span>
                Tienes {places.length} sitios guardados solo en este móvil. Haz una copia para no perderlos.
              </span>
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleExportLocalJson()}
                className="px-3 py-1.5 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition cursor-pointer"
              >
                Guardar copia
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.setItem(BACKUP_DISMISSED_COUNT_KEY, String(places.length));
                  } catch {
                    /* Ignorar */
                  }
                  setBackupDismissedAt(places.length);
                }}
                aria-label="Cerrar recordatorio"
                className="p-1 rounded-full text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 transition cursor-pointer"
              >
                <span className="material-symbols-outlined text-base leading-none">close</span>
              </button>
            </div>
          </div>
        )}
        {pathname !== "/new" && pathname !== "/docs" && places.length === 0 && (
          <div className="mb-3 p-3.5 rounded-2xl bg-orange-50/90 dark:bg-orange-950/30 border border-orange-200/80 dark:border-orange-800/50 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-orange-900 dark:text-orange-200">
              ¿Quieres probar cómo queda el mapa y la ruleta con datos reales?
            </p>
            <button
              type="button"
              onClick={() => seedLocalDemoPlaces()}
              className="px-3.5 py-1.5 rounded-full bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition cursor-pointer shrink-0"
            >
              Cargar 5 sitios de ejemplo
            </button>
          </div>
        )}
        {pathname === "/docs" ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => navigateAndroidRoute("/")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-orange-400 transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-base leading-none">arrow_back</span>
              <span>Volver al mapa</span>
            </button>
            <DocsViewer hasGlobalHeader localDocs={LOCAL_DOCS} />
          </div>
        ) : pathname === "/new" ? (
          <NewPlaceForm
            currentUserId="local-user"
            initialUrl={query?.get("url") || ""}
            initialTitle={query?.get("title") || ""}
            availableOccasions={occasions}
            popularTags={tags.map((t) => t.name)}
          />
        ) : (
          <PlacesExplorer
            key={`local-rev-${revision}`}
            initialPlaces={places}
            occasionsList={occasionsList}
            tagsList={tags}
            currentUserId="local-user"
            isAdmin={false}
            occasionMap={occasionMap}
            initialSavedFilters={savedFilters}
            workspaceMode="personal"
            activeSpaceName="Mi Mapa Personal (Local)"
            isSpaceAdmin={false}
          />
        )}
      </main>

      <MobileBottomNav />

      {showSwitchConfirm && (
        <div className="fixed inset-0 z-[1300] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-orange-600">backup</span>
                ¿Exportar tus sitios antes de conectar?
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Tienes <strong>{places.length}</strong> sitios guardados en este dispositivo. Tus datos locales no se borran si vuelves al Modo Local, pero no se suben automáticamente al servidor. Exporta una copia JSON para importarlos después en tu servidor.
              </p>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleExportLocalJson}
                className="w-full py-2.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-base leading-none">download</span>
                <span>Exportar mis {places.length} sitios (JSON)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSwitchConfirm(false);
                  onSwitchMode();
                }}
                className="w-full py-2.5 px-4 rounded-2xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
              >
                Continuar y conectar al servidor
              </button>
              <button
                type="button"
                onClick={() => setShowSwitchConfirm(false)}
                className="w-full py-2 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 text-xs font-semibold transition cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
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
          <GastroMapLogo size={48} />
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
    let cancelled = false;
    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), 3500);
    const navTimer = setTimeout(() => {
      fetch(`${savedServerUrl}/api/health`, {
        mode: "no-cors",
        signal: controller.signal,
      })
        .then(() => {
          if (!cancelled) window.location.replace(savedServerUrl);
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

  const messages = locale === "en" ? enMessages : esMessages;

  useEffect(() => {
    const bridge = (
      window as unknown as {
        GastroMapMonetization?: { bootstrap?: () => Promise<unknown> };
      }
    ).GastroMapMonetization;
    bridge?.bootstrap?.();

    const processSharedText = (rawText?: string | null) => {
      const text = rawText?.trim();
      if (!text) return;
      try {
        const mode = localStorage.getItem(RUNTIME_MODE_STORAGE_KEY);
        const srv = localStorage.getItem(SERVER_URL_STORAGE_KEY);
        if (mode === "server" && srv) {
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
      if (parts.url) search.set("url", parts.url);
      if (parts.title) search.set("title", parts.title);
      setTimeout(() => {
        navigateAndroidRoute(`/new?${search.toString()}`);
      }, 80);
    };

    const win = window as unknown as { __gastromapPendingShare?: string };
    if (win.__gastromapPendingShare) {
      const pending = win.__gastromapPendingShare;
      delete win.__gastromapPendingShare;
      processSharedText(pending);
    }

    const onShareEvent = (e: Event) => {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text;
      processSharedText(text);
    };
    window.addEventListener("gastromap:share-received", onShareEvent);
    return () => window.removeEventListener("gastromap:share-received", onShareEvent);
  }, []);

  return (
    <I18nProvider locale={locale} messages={messages as Record<string, unknown>}>
      <ThemeProvider>
        <AppModeProvider initialMode="local">
          <ToastProvider>
            {selectedMode === "connecting" ? (
              <div className="min-h-screen bg-[#faf8ff] dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center gap-4">
                <GastroMapLogo size={52} />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Conectando con tu servidor GastroMap…
                </p>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.removeItem(RUNTIME_MODE_STORAGE_KEY);
                    } catch {
                      /* Ignorar */
                    }
                    setSelectedMode("selector");
                  }}
                  className="px-4 py-2 rounded-full border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  Cambiar modo o servidor
                </button>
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
                <LocalGastroMapShell
                  onSwitchMode={() => {
                    try {
                      localStorage.removeItem(RUNTIME_MODE_STORAGE_KEY);
                    } catch {
                      /* Ignorar */
                    }
                    setSelectedMode("selector");
                  }}
                />
              </AndroidErrorBoundary>
            )}
          </ToastProvider>
        </AppModeProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
