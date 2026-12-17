import type { UserPlaceListSummary, ListPlaceItemDetail } from "@/lib/actions/lists";

export interface OfflineListSnapshot {
  list: UserPlaceListSummary;
  items: ListPlaceItemDetail[];
  savedAt: string;
}

const STORAGE_KEY = "gastromap_offline_lists_v1";

function readStore(): Record<string, OfflineListSnapshot> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OfflineListSnapshot>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, OfflineListSnapshot>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* Silenciar si el almacenamiento está lleno o bloqueado */
  }
}

export function saveOfflineListSnapshot(
  list: UserPlaceListSummary,
  items: ListPlaceItemDetail[]
): OfflineListSnapshot {
  const store = readStore();
  const snapshot: OfflineListSnapshot = {
    list,
    items,
    savedAt: new Date().toISOString(),
  };
  store[list.id] = snapshot;
  writeStore(store);
  return snapshot;
}

export function getOfflineListSnapshots(): Record<string, OfflineListSnapshot> {
  return readStore();
}

export function getOfflineListSnapshot(listId: string): OfflineListSnapshot | null {
  const store = readStore();
  return store[listId] || null;
}

export function removeOfflineListSnapshot(listId: string): void {
  const store = readStore();
  if (listId in store) {
    delete store[listId];
    writeStore(store);
  }
}

/**
 * Pre-cachea la guía pública y la app principal en Cache Storage para acceso offline en viaje.
 */
export async function precacheOfflineListRoutes(shareSlug?: string | null): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const cacheNames = await window.caches.keys();
    const targetName =
      cacheNames.find((name) => name.startsWith("gastromap-pages-")) || "gastromap-offline-lists";
    const cache = await window.caches.open(targetName);
    const urls = ["/"];
    if (shareSlug) {
      urls.push(`/guide/${encodeURIComponent(shareSlug)}`);
    }
    await Promise.allSettled(
      urls.map(async (url) => {
        const res = await fetch(url, { cache: "no-cache" });
        if (res.ok) {
          await cache.put(url, res);
        }
      })
    );
  } catch {
    /* Silenciar si Cache API no está disponible */
  }
}
