import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { useT } from "../../../src/lib/i18n/client";
import { GastroMapIcon } from "../../../src/components/ui/GastroMapLogo";
import androidVersion from "../../version.json";
import { navigateAndroidRoute } from "../shims/next/link";
import { UserHeader } from "../../../src/components/profile/UserHeader";
import { PlacesExplorer } from "../../../src/components/places/PlacesExplorer";
import { MobileBottomNav } from "../../../src/components/layout/MobileBottomNav";
import {
  getLocalProfile,
  LOCAL_PROFILE_UPDATED_EVENT,
  type LocalProfile,
} from "./localProfile";
import {
  getLocalDishesMap,
  getLocalLists,
  getLocalOccasions,
  getLocalPlaces,
  getLocalQuickNotes,
  getLocalSavedFilters,
  getLocalTags,
  seedLocalDemoPlaces,
} from "./localStore";

const NewPlaceForm = lazy(() =>
  import("../../../src/components/places/NewPlaceForm").then((m) => ({ default: m.NewPlaceForm }))
);
const LocalAdminView = lazy(() =>
  import("./LocalAdminView").then((m) => ({ default: m.LocalAdminView }))
);
const LocalDocsRoute = lazy(() => import("./LocalDocsRoute"));

const LAST_BACKUP_COUNT_KEY = "gastromap_local_last_backup_count";
const BACKUP_DISMISSED_COUNT_KEY = "gastromap_local_backup_dismissed_count";

export default function LocalGastroMapShell({
  onSwitchMode,
  locale,
}: {
  onSwitchMode: () => void;
  locale: "es" | "en";
}) {
  const { locale: activeLocale } = useT();
  const effectiveLocale = activeLocale || locale;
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
  }, [route]);

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    const capApp = (window as unknown as {
      Capacitor?: {
        Plugins?: {
          App?: {
            minimizeApp?: () => Promise<void> | void;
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
        const openDialog = document.querySelector('[role="dialog"], [aria-modal="true"]');
        if (openDialog) {
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          return;
        }
        if (route !== "/") {
          navigateAndroidRoute("/");
          return;
        }
        void capApp.minimizeApp?.();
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
      version: 3,
      exportedAt: new Date().toISOString(),
      source: "gastromap-android-local",
      places: places.map((p) => ({
        id: p.id,
        name: p.name,
        city: p.city,
        country: p.country,
        address: p.address,
        latitude: p.latitude,
        longitude: p.longitude,
        priceRange: p.priceRange,
        googleMapsUrl: p.googleMapsUrl,
        isClosed: Boolean(p.isClosed),
        extraLocations: p.extraLocations ?? [],
        occasions: p.occasions,
        tags: p.tags,
        personalStatus: p.personalStatus ?? "pending",
        rating: p.rating ?? null,
        isFavorite: Boolean(p.isFavorite),
        notes: p.notes ?? null,
        privateNotes: p.privateNotes ?? null,
        dishes: (dishesMap[p.id] ?? p.dishes ?? []).map((d) => ({
          name: d.name,
          votesCount: d.votesCount ?? 1,
        })),
      })),
      lists: getLocalLists(),
      savedFilters: getLocalSavedFilters(),
      quickNotes: getLocalQuickNotes(),
      occasions: getLocalOccasions(),
      tags: getLocalTags(),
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
      if ((err as { name?: string })?.name === "AbortError") {
        shared = true;
      }
    }

    if (!shared) {
      const { downloadBlob } = await import("../../../src/lib/download-file");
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
            locale: effectiveLocale,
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
              initialCity={query?.get("city") || ""}
              initialPrice={query?.get("price") || ""}
              initialTags={query?.get("tags") || ""}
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
