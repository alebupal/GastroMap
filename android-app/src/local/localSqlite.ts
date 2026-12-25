/**
 * Capa de persistencia nativa SQLite para Android (`@capacitor-community/sqlite`)
 * con caché síncrona en memoria y migración automática desde `localStorage`.
 *
 * - En Android nativo: abre la BD `gastromap_local.db`, crea la tabla `local_kv`,
 *   migra automáticamente las claves existentes de `localStorage` (si SQLite aún
 *   no las tiene) e hidrata el Map en memoria. Todas las lecturas siguen siendo
 *   síncronas y las escrituras se persisten en SQLite sin el límite de 5 MB.
 * - En navegador web (preview/tests): cae transparentemente a `localStorage`.
 */
import type { SQLiteDBConnection } from "@capacitor-community/sqlite";

const DB_NAME = "gastromap_local";
const DB_VERSION = 1;

const memoryCache = new Map<string, string>();
let dbConn: SQLiteDBConnection | null = null;
let initPromise: Promise<boolean> | null = null;
let sqliteActive = false;

function isNativeAndroid(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  };
  return Boolean(win.Capacitor?.isNativePlatform?.() && win.Capacitor?.getPlatform?.() === "android");
}

export function isUsingSqlite(): boolean {
  return sqliteActive && dbConn !== null;
}

export function readLocalKv(key: string): string | null {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) ?? null;
  }
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocalKv(key: string, serializedValue: string): boolean {
  memoryCache.set(key, serializedValue);

  if (sqliteActive && dbConn) {
    const conn = dbConn;
    void conn
      .run(
        "INSERT OR REPLACE INTO local_kv (key, value, updated_at) VALUES (?, ?, ?)",
        [key, serializedValue, Date.now()]
      )
      .catch((err) => {
        console.warn("[SQLite] Error persistiendo clave", key, err);
      });
    // Espejo ligero opcional solo para claves de catálogo no sensibles cuando caben en localStorage
    if (
      typeof window !== "undefined" &&
      !key.includes("profile") &&
      serializedValue.length < 512_000
    ) {
      try {
        window.localStorage.setItem(key, serializedValue);
      } catch {
        /* En modo SQLite, la cuota llena de localStorage no es un error */
      }
    }
    return true;
  }

  if (typeof window === "undefined") return false;
  try {
    // En navegador/fallback sin SQLite nativo persistimos solo si la clave pertenece al prefijo local de GastroMap
    if (key.startsWith("gastromap_")) {
      window.localStorage.setItem(key, serializedValue);
    }
    return true;
  } catch (err) {
    try {
      window.dispatchEvent(
        new CustomEvent("gastromap:local-storage-error", {
          detail: { key, error: err instanceof Error ? err.message : "quota_exceeded" },
        })
      );
    } catch {
      /* Silencioso */
    }
    return false;
  }
}

export function removeLocalKv(key: string): void {
  memoryCache.delete(key);
  if (sqliteActive && dbConn) {
    const conn = dbConn;
    void conn.run("DELETE FROM local_kv WHERE key = ?", [key]).catch(() => {
      /* Silencioso */
    });
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* Silencioso */
    }
  }
}

/**
 * Inicializa SQLite nativo en Android, migra datos existentes de `localStorage`
 * si aún no estaban en la base de datos e hidrata la caché en memoria.
 */
export async function initLocalSqlite(knownKeys: readonly string[]): Promise<boolean> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    if (!isNativeAndroid()) {
      return false;
    }
    try {
      const { CapacitorSQLite, SQLiteConnection } = await import("@capacitor-community/sqlite");
      const sqlite = new SQLiteConnection(CapacitorSQLite);
      const isConn = await sqlite.isConnection(DB_NAME, false);
      const conn = isConn.result
        ? await sqlite.retrieveConnection(DB_NAME, false)
        : await sqlite.createConnection(DB_NAME, false, "no-encryption", DB_VERSION, false);

      await conn.open();
      await conn.execute(
        "CREATE TABLE IF NOT EXISTS local_kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL, updated_at INTEGER NOT NULL);"
      );

      const queryRes = await conn.query("SELECT key, value FROM local_kv;");
      const existingKeys = new Set<string>();
      for (const row of queryRes.values || []) {
        const k = String(row.key || "");
        const v = String(row.value ?? "");
        if (k) {
          memoryCache.set(k, v);
          existingKeys.add(k);
        }
      }

      // Migración automática única desde localStorage -> SQLite
      let migrated = 0;
      const now = Date.now();
      for (const key of knownKeys) {
        if (existingKeys.has(key)) continue;
        try {
          const legacyVal = window.localStorage.getItem(key);
          if (legacyVal !== null) {
            await conn.run(
              "INSERT OR REPLACE INTO local_kv (key, value, updated_at) VALUES (?, ?, ?)",
              [key, legacyVal, now]
            );
            memoryCache.set(key, legacyVal);
            migrated++;
          }
        } catch {
          /* Ignorar clave individual si falla */
        }
      }

      dbConn = conn;
      sqliteActive = true;
      if (migrated > 0) {
        console.info(`[SQLite] Migradas ${migrated} claves desde localStorage a SQLite nativo.`);
      }
      return true;
    } catch (err) {
      console.warn("[SQLite] No se pudo inicializar SQLite nativo; usando localStorage:", err);
      dbConn = null;
      sqliteActive = false;
      return false;
    }
  })();
  return initPromise;
}
