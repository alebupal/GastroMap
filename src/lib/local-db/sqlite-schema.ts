/**
 * Esquema SQLite local para el Modo Local de GastroMap en Android (Capacitor).
 * Reproduce el subconjunto personal de PostgreSQL sin requerir PostGIS:
 * las distancias se calculan mediante Haversine sobre (lat, lng).
 */
export const LOCAL_SQLITE_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS local_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS occasions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'restaurant',
    sort_order INTEGER NOT NULL DEFAULT 0
  );`,
  `CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
  );`,
  `CREATE TABLE IF NOT EXISTS places (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    address TEXT,
    city TEXT,
    country TEXT,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    price_range TEXT,
    google_maps_url TEXT,
    is_closed INTEGER NOT NULL DEFAULT 0,
    deleted_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS place_extra_locations (
    id TEXT PRIMARY KEY,
    place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
    address TEXT,
    city TEXT,
    country TEXT,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    google_maps_url TEXT,
    created_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS place_occasions (
    place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
    occasion_id TEXT NOT NULL REFERENCES occasions(id) ON DELETE CASCADE,
    PRIMARY KEY (place_id, occasion_id)
  );`,
  `CREATE TABLE IF NOT EXISTS place_tags (
    place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (place_id, tag_id)
  );`,
  `CREATE TABLE IF NOT EXISTS user_places (
    place_id TEXT PRIMARY KEY REFERENCES places(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending',
    personal_rating INTEGER,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    private_notes TEXT,
    visited_at TEXT,
    updated_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS place_dishes (
    id TEXT PRIMARY KEY,
    place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    votes INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS lists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    icon TEXT NOT NULL DEFAULT 'bookmark',
    filter_criteria TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS list_items (
    id TEXT PRIMARY KEY,
    list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    day_label TEXT,
    stop_note TEXT,
    added_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS saved_filters (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'filter_alt',
    criteria TEXT NOT NULL,
    created_at TEXT NOT NULL
  );`,
] as const;

export const LOCAL_SQLITE_INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS idx_local_places_city ON places(city);`,
  `CREATE INDEX IF NOT EXISTS idx_local_places_deleted ON places(deleted_at);`,
  `CREATE INDEX IF NOT EXISTS idx_local_user_places_status ON user_places(status);`,
  `CREATE INDEX IF NOT EXISTS idx_local_list_items_list ON list_items(list_id, position);`,
] as const;
