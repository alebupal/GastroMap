import { migrate } from "drizzle-orm/postgres-js/migrator";
import { sql } from "drizzle-orm";
import { db } from "./index";

let migrationPromise: Promise<void> | null = null;

/**
 * Aplica automáticamente las migraciones pendientes de Drizzle ORM
 * si aún no se han aplicado. Es idempotente y seguro ante concurrencia.
 */
export async function runMigrations(): Promise<void> {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      try {
        console.log("[DB] Comprobando y aplicando migraciones pendientes de Drizzle...");
        await migrate(db, { migrationsFolder: "./drizzle" });
        // Asegurar que columnas y tablas añadidas posteriormente existan
        try {
          await db.execute(
            sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS locale VARCHAR(10) DEFAULT 'es';`
          );
          await db.execute(
            sql`ALTER TABLE invitations ADD COLUMN IF NOT EXISTS used_by_id uuid REFERENCES users(id) ON DELETE SET NULL;`
          );
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS group_invitation_uses (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
              invitation_id uuid NOT NULL REFERENCES group_invitations(id) ON DELETE CASCADE,
              user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              used_at timestamp with time zone DEFAULT now() NOT NULL
            );
          `);
          await db.execute(
            sql`CREATE UNIQUE INDEX IF NOT EXISTS group_invitation_uses_pair_idx ON group_invitation_uses (invitation_id, user_id);`
          );
          await db.execute(
            sql`CREATE INDEX IF NOT EXISTS group_invitation_uses_inv_idx ON group_invitation_uses (invitation_id);`
          );
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS place_locations (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
              place_id uuid NOT NULL REFERENCES places(id) ON DELETE CASCADE,
              label varchar(120),
              address text,
              city varchar(100),
              country varchar(100),
              latitude double precision,
              longitude double precision,
              google_maps_url text,
              maps_url_key varchar(255),
              google_place_id varchar(255),
              created_at timestamp with time zone DEFAULT now() NOT NULL
            );
          `);
          await db.execute(
            sql`CREATE INDEX IF NOT EXISTS place_locations_place_idx ON place_locations (place_id);`
          );
          await db.execute(
            sql`CREATE INDEX IF NOT EXISTS place_locations_coords_idx ON place_locations (latitude, longitude);`
          );
          await db.execute(sql`
            CREATE TABLE IF NOT EXISTS place_match_dismissals (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
              place_a_id uuid NOT NULL REFERENCES places(id) ON DELETE CASCADE,
              place_b_id uuid NOT NULL REFERENCES places(id) ON DELETE CASCADE,
              kind varchar(24) NOT NULL,
              dismissed_by_id uuid REFERENCES users(id) ON DELETE SET NULL,
              created_at timestamp with time zone DEFAULT now() NOT NULL
            );
          `);
          await db.execute(
            sql`CREATE UNIQUE INDEX IF NOT EXISTS place_match_dismissals_pair_kind_idx ON place_match_dismissals (place_a_id, place_b_id, kind);`
          );
          await db.execute(
            sql`CREATE INDEX IF NOT EXISTS place_match_dismissals_place_a_idx ON place_match_dismissals (place_a_id);`
          );
          await db.execute(
            sql`CREATE INDEX IF NOT EXISTS place_match_dismissals_place_b_idx ON place_match_dismissals (place_b_id);`
          );
        } catch {
          // Ignorar si las tablas base aún no existen
        }
        console.log("[DB] Migraciones aplicadas correctamente.");
      } catch (error) {
        console.error("[DB] Error al aplicar migraciones automáticas:", error);
        // Reseteamos la promesa para permitir reintentar en la próxima llamada
        migrationPromise = null;
        throw error;
      }
    })();
  }
  return migrationPromise;
}
