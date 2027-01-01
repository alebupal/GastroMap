const SW_VERSION = new URL(self.location.href).searchParams.get("v") || "v3";
const CACHE_VERSION = `gastromap-pages-${SW_VERSION}`;
const RUNTIME_CACHE = `gastromap-runtime-${SW_VERSION}`;
const TILES_CACHE = "gastromap-tiles-v1";
const MAX_TILES_ENTRIES = 600;

const PRECACHE_URLS = [
  "/manifest.json",
  "/icon.svg",
];

// Helper para limitar tamaño de caché (ej. teselas de mapas)
async function trimCache(cacheName, maxItems) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxItems) {
      await cache.delete(keys[0]);
      trimCache(cacheName, maxItems);
    }
  } catch (_) {}
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.warn("[SW] Precache advertencia:", err);
      })
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  const currentCaches = [CACHE_VERSION, RUNTIME_CACHE, TILES_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => !currentCaches.includes(name))
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Solo peticiones GET
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Nunca interceptar el propio SW, manifest, HMR de desarrollo, endpoints API ni payloads RSC
  if (
    url.origin === self.location.origin &&
    (url.pathname === "/sw.js" ||
      url.pathname === "/manifest.json" ||
      url.pathname.startsWith("/_next/webpack-hmr") ||
      url.pathname.startsWith("/api/") ||
      url.searchParams.has("_rsc"))
  ) {
    return;
  }

  // 1. Teselas de mapas (OpenStreetMap, CartoDB, Esri)
  const host = url.hostname.toLowerCase();
  const isTileHost =
    host === "tile.openstreetmap.org" ||
    host.endsWith(".tile.openstreetmap.org") ||
    host === "basemaps.cartocdn.com" ||
    host.endsWith(".basemaps.cartocdn.com") ||
    host === "server.arcgisonline.com";

  if (isTileHost || url.pathname.includes("/tile/")) {
    event.respondWith(
      caches.open(TILES_CACHE).then((cache) =>
        cache.match(request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;

          return fetch(request)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.status === 200) {
                cache.put(request, networkResponse.clone());
                trimCache(TILES_CACHE, MAX_TILES_ENTRIES);
              }
              return networkResponse;
            })
            .catch(() => {
              return new Response("", { status: 408, headers: { "Content-Type": "image/png" } });
            });
        })
      )
    );
    return;
  }

  // 2. Chunks estáticos con hash de Next.js en producción (inmutables por versión -> Cache First)
  if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;

        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // 3. Fuentes e imágenes estáticas fuera de _next/static (Stale-While-Revalidate)
  if (url.pathname.match(/\.(woff2?|ttf|eot|png|jpg|jpeg|svg|webp|ico)$/i)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const clone = networkResponse.clone();
              caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, clone));
            }
            return networkResponse;
          })
          .catch(() => cached);

        return cached || fetchPromise;
      })
    );
    return;
  }

  // 4. Documentos HTML y navegación de páginas (Network First sin caché HTTP intermedia)
  if (request.mode === "navigate" || request.headers.get("accept")?.includes("text/html")) {
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then((networkResponse) => {
          const cc = (networkResponse?.headers?.get("cache-control") || "").toLowerCase();
          const isPrivateHtml = cc.includes("no-store") || cc.includes("private");
          const isAuthRoute =
            url.pathname === "/" ||
            url.pathname.startsWith("/admin") ||
            url.pathname.startsWith("/group-admin") ||
            url.pathname.startsWith("/new");
          if (networkResponse && networkResponse.status === 200 && !isPrivateHtml && !isAuthRoute) {
            const clone = networkResponse.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            return caches.match("/").then((rootCached) => rootCached || new Response("GastroMap Offline", { status: 503 }));
          })
        )
    );
    return;
  }

  // 5. Otros recursos del mismo origen (Stale-While-Revalidate)
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const clone = networkResponse.clone();
              caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, clone));
            }
            return networkResponse;
          })
          .catch(() => cached);

        return cached || fetchPromise;
      })
    );
  }
});
