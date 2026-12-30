import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { I18nProvider } from "../../src/lib/i18n/client";
import esMessages from "../../src/locales/es.json";
import { ThemeProvider } from "../../src/components/theme/ThemeProvider";
import { ToastProvider } from "../../src/components/ui/Toast";
import { AppModeProvider } from "../../src/lib/app-mode";
import {
  extractSharedPlaceParts,
  normalizeServerUrl,
  RUNTIME_MODE_STORAGE_KEY,
  SERVER_URL_STORAGE_KEY,
} from "../../src/lib/app-capabilities";
import { GastroMapIcon, GastroMapLogo } from "../../src/components/ui/GastroMapLogo";
import { SITE_URL, SITE_DISPLAY_URL } from "../../src/lib/site-config";
import type { Messages } from "../../src/lib/i18n/messages";
import androidVersion from "../version.json";
import { navigateAndroidRoute } from "./shims/next/link";
import { UserHeader } from "../../src/components/profile/UserHeader";
import { PlacesExplorer } from "../../src/components/places/PlacesExplorer";
import { MobileBottomNav } from "../../src/components/layout/MobileBottomNav";
import {
  getLocalProfile,
  hasSavedLocalProfile,
  LOCAL_PROFILE_STORAGE_KEY,
  LOCAL_PROFILE_UPDATED_EVENT,
  saveLocalProfile,
  type LocalProfile,
} from "./local/localProfile";
import { initLocalSqlite } from "./local/localSqlite";

const NewPlaceForm = lazy(() =>
  import("../../src/components/places/NewPlaceForm").then((m) => ({ default: m.NewPlaceForm }))
);
const LocalAdminView = lazy(() =>
  import("./local/LocalAdminView").then((m) => ({ default: m.LocalAdminView }))
);
const LocalDocsRoute = lazy(() => import("./local/LocalDocsRoute"));
import {
  getLocalDishesMap,
  getLocalOccasions,
  getLocalPlaces,
  getLocalSavedFilters,
  getLocalTags,
  LOCAL_STORAGE_KEYS,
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

const LAST_BACKUP_COUNT_KEY = "gastromap_local_last_backup_count";
const BACKUP_DISMISSED_COUNT_KEY = "gastromap_local_backup_dismissed_count";

function LocalGastroMapShell({
  onSwitchMode,
  locale,
}: {
  onSwitchMode: () => void;
  locale: "es" | "en";
}) {
  const [route, setRoute] = useState<string>("/");
  const [revision, setRevision] = useState(0);
  const [showSwitchConfirm, setShowSwitchConfirm] = useState(false);
  const [localProfile, setLocalProfile] = useState<LocalProfile>(() => getLocalProfile());

  useEffect(() => {
    const onProfileUpdated = (e: Event) => {
      const detail = (e as CustomEvent<LocalProfile>).detail;
      setLocalProfile(detail || getLocalProfile());
    };
    window.addEventListener(LOCAL_PROFILE_UPDATED_EVENT, onProfileUpdated);
    return () => window.removeEventListener(LOCAL_PROFILE_UPDATED_EVENT, onProfileUpdated);
  }, []);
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

  const places = useMemo(() => {
    void revision;
    return getLocalPlaces();
  }, [revision]);
  const occasions = useMemo(() => {
    void revision;
    return getLocalOccasions();
  }, [revision]);
  const tags = useMemo(() => {
    void revision;
    const rawTags = getLocalTags();
    return rawTags.map((t) => ({
      ...t,
      placesCount: places.filter((p) => p.tags.includes(t.name)).length,
    }));
  }, [places, revision]);
  const savedFilters = useMemo(() => {
    void revision;
    return getLocalSavedFilters();
  }, [revision]);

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
      const { downloadBlob } = await import("../../src/lib/download-file");
      await downloadBlob(blob, fileName);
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
    <div className="min-h-screen flex flex-col bg-[#faf8ff] dark:bg-slate-950">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6">
        <UserHeader
          currentUser={{
            id: "local-user",
            username: localProfile.username,
            name: localProfile.name,
            email: localProfile.email,
            role: "user",
            locale,
          }}
          workspace={{
            mode: "personal",
            groupId: null,
            scopeKey: "personal:local-user",
            group: null,
            isSpaceAdmin: false,
            myGroups: [],
            personalPlacesCount: places.length,
          }}
          exploreListsEnabled={false}
        />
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
        {pathname === "/admin" ? (
          <Suspense
            fallback={
              <div className="p-8 text-center text-xs font-semibold text-slate-400">
                Cargando panel…
              </div>
            }
          >
            <LocalAdminView
              onExportBackup={() => void handleExportLocalJson()}
              onDataChanged={() => setRevision((r) => r + 1)}
            />
          </Suspense>
        ) : pathname === "/docs" ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => navigateAndroidRoute("/")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-orange-400 transition cursor-pointer"
            >
              <span className="material-symbols-outlined text-base leading-none">arrow_back</span>
              <span>Volver al mapa</span>
            </button>
            <Suspense
              fallback={
                <div className="p-8 text-center text-xs font-semibold text-slate-400">
                  Cargando documentación…
                </div>
              }
            >
              <LocalDocsRoute />
            </Suspense>
          </div>
        ) : pathname === "/new" ? (
          <Suspense
            fallback={
              <div className="p-8 text-center text-xs font-semibold text-slate-400">
                Cargando formulario…
              </div>
            }
          >
            <NewPlaceForm
              currentUserId="local-user"
              initialUrl={query?.get("url") || ""}
              initialTitle={query?.get("title") || ""}
              initialNotes={query?.get("notes") || ""}
              initialDraftId={query?.get("draftId") || ""}
              initialQuickMode={query?.get("quickNote") === "1"}
              initialQuickNoteText={query?.get("quickText") || ""}
              availableOccasions={occasions.map((o) => ({
                ...o,
                scopeKey: "personal:local-user",
                createdAt: new Date(0),
              }))}
              popularTags={tags.map((t) => t.name)}
            />
          </Suspense>
        ) : (
          <PlacesExplorer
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
            onSeedDemoPlaces={() => {
              seedLocalDemoPlaces();
            }}
          />
        )}
      </main>

      <footer className="w-full bg-[#f2f3ff] dark:bg-slate-900/60 border-t border-slate-200/60 dark:border-slate-800/60 pt-4 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:py-6 lg:pb-6 mt-3 lg:mt-6">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <GastroMapIcon className="w-6 h-6 shrink-0 shadow-xs rounded-[28%]" />
            <span className="font-bold text-slate-900 dark:text-slate-100">
              Gastro<span className="text-[#ea580c]">Map</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              v{androidVersion.versionName}
            </span>
          </div>

          <div className="flex items-center gap-4 font-semibold flex-wrap justify-center">
            <a
              href="https://gastromap.duckdns.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-orange-600 transition"
            >
              Web oficial
            </a>
            <button
              type="button"
              onClick={() => navigateAndroidRoute("/docs")}
              className="hover:text-orange-600 transition cursor-pointer"
            >
              Documentación
            </button>
            <a
              href="https://github.com/alebupal/GastroMap"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-orange-600 transition"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>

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
    void initLocalSqlite([...Object.values(LOCAL_STORAGE_KEYS), LOCAL_PROFILE_STORAGE_KEY]).then(
      () => {
        if (active) {
          window.dispatchEvent(new Event("gastromap:local-updated"));
          window.dispatchEvent(new CustomEvent(LOCAL_PROFILE_UPDATED_EVENT));
        }
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const [enMessages, setEnMessages] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (locale !== "en" || enMessages) return;
    let active = true;
    void import("../../src/locales/en.json").then((mod) => {
      if (active) setEnMessages(mod.default as Record<string, unknown>);
    });
    return () => {
      active = false;
    };
  }, [locale, enMessages]);

  const messages = locale === "en" && enMessages ? enMessages : esMessages;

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
        if (parsed.hostname.toLowerCase() !== "import") return;
        const rawHashList = new URLSearchParams(parsed.hash.replace(/^#/, "")).get("list");
        const hashList = rawHashList ? rawHashList.replace(/^list=/i, "").trim() : null;
        const srcUrl = parsed.searchParams.get("src");
        let listPayload: unknown = null;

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
          newPlaces.unshift({
            id: placeId,
            name,
            city,
            country: "España",
            address: item.address ? String(item.address).trim() : null,
            priceRange: item.priceRange ? String(item.priceRange).trim() : "20-30",
            latitude: typeof item.latitude === "number" ? item.latitude : null,
            longitude: typeof item.longitude === "number" ? item.longitude : null,
            googleMapsUrl: item.googleMapsUrl || "",
            mapsUrlKey: mapsKey || null,
            googlePlaceId: null,
            communityPublished: false,
            isClosed: false,
            description: null,
            notes: item.note || item.notes || null,
            privateNotes: null,
            status: "open",
            isFavorite: false,
            personalStatus: "pending",
            rating: null,
            triedAt: null,
            createdById: "local-user",
            createdByName: "Local",
            createdByUsername: "local",
            groupId: null,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            occasions: occasionIds,
            tags,
            extraLocations: [],
            commentsCount: 0,
            dishesCount: 0,
            topDishes: [],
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
    <I18nProvider locale={locale} messages={messages as unknown as Messages}>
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
              </AndroidErrorBoundary>
            )}
          </ToastProvider>
        </AppModeProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
