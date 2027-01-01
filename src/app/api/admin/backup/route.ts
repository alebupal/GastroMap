import { NextRequest, NextResponse } from "next/server";
import { eq, ne, and, isNull, sql, getTableName, getTableColumns, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { normalizeMapsUrlKey } from "@/lib/place-identity";
import { versionService } from "@/services/versionService";
import { getDemoAutoResetConfig } from "@/lib/demo-auto-reset";
import { isValidAiBaseUrl } from "@/lib/ai/config";
import { importPlacesAction, type ImportPlacePayload } from "@/lib/actions/export-import";

export const dynamic = "force-dynamic";

// Tablas que no tiene sentido respaldar (sesiones activas)
const EXCLUDED = new Set(["sessions"]);

function sanitizeRow(
  row: Record<string, unknown>,
  allowedCols?: Set<string>
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (allowedCols && !allowedCols.has(k)) continue;
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) {
      clean[k] = new Date(v);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

/**
 * Descarga un volcado JSON de la base de datos (solo administradores).
 * Incluye hashes de contraseña: trátalo como información sensible.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const demoConfig = await getDemoAutoResetConfig();
  if (demoConfig.locked || demoConfig.enabled) {
    return NextResponse.json(
      { error: "La descarga de backups está deshabilitada en instancias en modo demo." },
      { status: 403 }
    );
  }

  const tables: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};

  for (const value of Object.values(schema)) {
    if (!is(value, PgTable)) continue;
    const name = getTableName(value);
    if (EXCLUDED.has(name)) continue;
    const rows = await db.select().from(value);
    const filteredRows =
      name === "app_settings"
        ? rows.filter((r) => (r as { key?: string }).key !== "demo_auto_reset_lock_hash")
        : rows;
    tables[name] = filteredRows;
    counts[name] = filteredRows.length;
  }

  await logAudit({
    actorUserId: user.id,
    entityType: "system",
    entityId: user.id,
    action: "backup_downloaded",
    metadata: counts,
  });

  const payload = {
    app: "GastroMap",
    version: versionService.getLocalVersion(),
    createdAt: new Date().toISOString(),
    counts,
    tables,
  };

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return new NextResponse(JSON.stringify(payload), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="gastromap-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

interface BackupPayload {
  version?: unknown;
  places?: unknown;
  tables?: Record<string, unknown[]>;
}

/**
 * Restaura una copia de seguridad completa o importa un archivo JSON de establecimientos.
 */
export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  let rawPayload: unknown;
  const contentType = request.headers.get("content-type") || "";

  const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json(
        { error: "No se proporcionó ningún archivo de copia de seguridad." },
        { status: 400 }
      );
    }
    if (file.size > MAX_BACKUP_BYTES) {
      return NextResponse.json(
        { error: "El archivo de copia de seguridad supera el límite máximo permitido (25 MB)." },
        { status: 413 }
      );
    }
    const text = await file.text();
    try {
      rawPayload = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { error: "El archivo no contiene un formato JSON válido." },
        { status: 400 }
      );
    }
  } else {
    const contentLen = Number(request.headers.get("content-length") || "0");
    if (contentLen > MAX_BACKUP_BYTES) {
      return NextResponse.json(
        { error: "La solicitud supera el límite máximo permitido (25 MB)." },
        { status: 413 }
      );
    }
    try {
      if (!request.body) {
        return NextResponse.json({ error: "Cuerpo de solicitud JSON no válido." }, { status: 400 });
      }
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_BACKUP_BYTES) {
            await reader.cancel().catch(() => {});
            return NextResponse.json(
              { error: "La solicitud supera el límite máximo permitido (25 MB)." },
              { status: 413 }
            );
          }
          chunks.push(value);
        }
      }
      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const text = new TextDecoder().decode(merged);
      rawPayload = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { error: "Cuerpo de solicitud JSON no válido." },
        { status: 400 }
      );
    }
  }

  if (!rawPayload || typeof rawPayload !== "object") {
    return NextResponse.json(
      { error: "El formato de los datos de copia de seguridad no es válido." },
      { status: 400 }
    );
  }

  const payload = rawPayload as BackupPayload;

  // Caso 1: Archivo de importación simple de establecimientos (array o { places: [...] })
  if (!payload.tables && (Array.isArray(rawPayload) || Array.isArray(payload.places))) {
    const items = (Array.isArray(rawPayload) ? rawPayload : payload.places) as ImportPlacePayload[];
    const res = await importPlacesAction(items, true);
    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({
      success: true,
      message: `Importados ${res.importedCount || 0} establecimientos correctamente.`,
      importedCount: res.importedCount,
    });
  }

  // Caso 2: Copia de seguridad completa de base de datos GastroMap
  if (!payload.tables || typeof payload.tables !== "object") {
    return NextResponse.json(
      { error: "El archivo JSON no contiene tablas de base de datos reconocidas." },
      { status: 400 }
    );
  }

  const demoConfig = await getDemoAutoResetConfig();
  if (demoConfig.locked) {
    return NextResponse.json(
      {
        error: demoConfig.envLocked
          ? "La demo está bloqueada por variables de entorno (.env / Docker); la restauración completa está deshabilitada."
          : "La demo auto-reiniciable está bloqueada con PIN; desbloquéala antes de restaurar una copia completa.",
      },
      { status: 403 }
    );
  }

  const tableMap: Record<string, PgTable> = {};
  for (const value of Object.values(schema)) {
    if (is(value, PgTable)) {
      const name = getTableName(value);
      tableMap[name] = value;
    }
  }

  const INSERT_ORDER = [
    "app_settings",
    "users",
    "occasions",
    "tags",
    "invitations",
    "sharing_groups",
    "places",
    "place_locations",
    "place_match_dismissals",
    "place_lists",
    "place_list_items",
    "place_list_votes",
    "group_invitations",
    "group_join_requests",
    "sharing_group_members",
    "place_occasions",
    "place_tags",
    "user_places",
    "place_comments",
    "place_dishes",
    "place_dish_votes",
    "group_polls",
    "group_poll_options",
    "group_poll_votes",
    "saved_filters",
    "audit_logs",
    "api_usage",
    "places_api_cache",
  ];

  // Incluir también cualquier tabla presente en el esquema actual que no esté en el backup
  // para asegurar que se vacíe antes de restaurar (evitando FKs colgantes)
  for (const tName of Object.keys(tableMap)) {
    if (!INSERT_ORDER.includes(tName) && !EXCLUDED.has(tName)) {
      INSERT_ORDER.push(tName);
    }
  }

  const restoredCounts: Record<string, number> = {};
  let finalActorUserId = user.id;

  try {
    await db.transaction(async (tx) => {
      // 1. Borrado de tablas en orden inverso respetando integridad referencial
      const deleteOrder = [...INSERT_ORDER].reverse();
      for (const tableName of deleteOrder) {
        if (tableName === "users") {
          // Mantener temporalmente la cuenta del administrador actual para no invalidar la sesión en curso
          await tx.delete(schema.users).where(ne(schema.users.id, user.id));
        } else if (tableMap[tableName]) {
          await tx.delete(tableMap[tableName]);
        }
      }

      // 2. Inserción de filas en orden de dependencias
      for (const tableName of INSERT_ORDER) {
        const rows = payload.tables?.[tableName];
        const table = tableMap[tableName];
        if (Array.isArray(rows) && rows.length > 0 && table) {
          const allowedCols = new Set(Object.keys(getTableColumns(table)));
          let rowsToInsert = rows.map((r) => {
            const clean = sanitizeRow(r as Record<string, unknown>, allowedCols);
            if (
              tableName === "places" &&
              typeof clean.googleMapsUrl === "string" &&
              !clean.mapsUrlKey
            ) {
              clean.mapsUrlKey = normalizeMapsUrlKey(clean.googleMapsUrl);
            }
            return clean;
          });

          if (tableName === "app_settings") {
            rowsToInsert = rowsToInsert.filter((r) => {
              const key = typeof r.key === "string" ? r.key.trim() : "";
              if (!key || key.startsWith("demo_auto_reset_")) return false;
              if (
                (key === "ai_base_url" || key === "ai_searxng_url") &&
                typeof r.value === "string" &&
                r.value.trim() &&
                !isValidAiBaseUrl(r.value)
              ) {
                return false;
              }
              return true;
            });
          }

          if (tableName === "users") {
            const currentAdminById = rowsToInsert.find((r) => r.id === user.id);
            const normalizedCurrentEmail = user.email.trim().toLowerCase();
            const normalizedCurrentUsername = user.username?.trim().toLowerCase() || null;

            const conflictingBackupUser = !currentAdminById
              ? rowsToInsert.find((r) => {
                  const rowEmail = typeof r.email === "string" ? r.email.trim().toLowerCase() : "";
                  const rowUsername =
                    typeof r.username === "string" ? r.username.trim().toLowerCase() : null;
                  return (
                    rowEmail === normalizedCurrentEmail ||
                    (normalizedCurrentUsername && rowUsername === normalizedCurrentUsername)
                  );
                })
              : null;

            if (currentAdminById) {
              // Mismo UUID: actualizamos la fila del admin actual con los datos del backup
              await tx
                .update(schema.users)
                .set(currentAdminById)
                .where(eq(schema.users.id, user.id));
              rowsToInsert = rowsToInsert.filter((r) => r.id !== user.id);
            } else if (conflictingBackupUser && typeof conflictingBackupUser.id === "string") {
              // El mismo email/username existe en el backup con un UUID distinto (ej. tras reinstalar o /setup):
              // 1) Liberamos temporalmente las constraints únicas del admin actual
              await tx
                .update(schema.users)
                .set({
                  email: `__restore_tmp_${user.id}@local.invalid`,
                  username: `__rtmp_${user.id.replace(/-/g, "").slice(0, 16)}`,
                })
                .where(eq(schema.users.id, user.id));

              // 2) Insertamos todos los usuarios del backup con sus UUIDs originales intactos
              const chunkSize = 100;
              for (let i = 0; i < rowsToInsert.length; i += chunkSize) {
                const chunk = rowsToInsert.slice(i, i + chunkSize) as unknown as Array<
                  typeof schema.users.$inferInsert
                >;
                await tx.insert(schema.users).values(chunk);
              }

              // 3) Reasignamos las sesiones activas al UUID restaurado y eliminamos la cuenta temporal
              const restoredAdminId = conflictingBackupUser.id;
              await tx
                .update(schema.sessions)
                .set({ userId: restoredAdminId })
                .where(eq(schema.sessions.userId, user.id));
              await tx.delete(schema.users).where(eq(schema.users.id, user.id));
              finalActorUserId = restoredAdminId;
              rowsToInsert = [];
            }
          }

          if (rowsToInsert.length > 0) {
            const chunkSize = 100;
            for (let i = 0; i < rowsToInsert.length; i += chunkSize) {
              const chunk = rowsToInsert.slice(i, i + chunkSize);
              await tx
                .insert(table as typeof schema.places)
                .values(chunk as unknown as Array<typeof schema.places.$inferInsert>);
            }
          }
          restoredCounts[tableName] = rows.length;
        }
      }

      // 3. Compatibilidad automática si el backup proviene de v0.1.x (sin espacios/Pinono ni scopeKey)
      const backupVersion = typeof payload.version === "string" ? payload.version.trim() : "";
      const tablesObj = payload.tables!;
      const placesRows = Array.isArray(tablesObj.places)
        ? (tablesObj.places as Array<Record<string, unknown>>)
        : [];
      const occasionsRows = Array.isArray(tablesObj.occasions)
        ? (tablesObj.occasions as Array<Record<string, unknown>>)
        : [];
      const isLegacyV1Backup =
        backupVersion.startsWith("0.1.") ||
        (placesRows.length > 0 &&
          placesRows.every((p: Record<string, unknown>) => p.groupId === undefined)) ||
        (occasionsRows.length > 0 &&
          occasionsRows.every((o: Record<string, unknown>) => o.scopeKey === undefined));

      if (isLegacyV1Backup) {
        const allUsers = await tx
          .select({ id: schema.users.id, role: schema.users.role })
          .from(schema.users);
        const ownerUser =
          allUsers.find((u) => u.role === "admin") || allUsers[0];

        if (ownerUser) {
          let [defaultGroup] = await tx
            .select({ id: schema.sharingGroups.id })
            .from(schema.sharingGroups)
            .orderBy(schema.sharingGroups.createdAt)
            .limit(1);

          if (!defaultGroup) {
            const [created] = await tx
              .insert(schema.sharingGroups)
              .values({
                name: "Grupo Principal",
                icon: "🍻",
                description: "Grupo importado desde copia de seguridad",
                ownerUserId: ownerUser.id,
              })
              .returning({ id: schema.sharingGroups.id });
            defaultGroup = created;
          }

          const defaultScope = `group:${defaultGroup.id}`;

          for (const u of allUsers) {
            await tx
              .insert(schema.sharingGroupMembers)
              .values({
                groupId: defaultGroup.id,
                userId: u.id,
                role: u.role === "admin" ? "admin" : "member",
              })
              .onConflictDoNothing();
          }

          await tx
            .update(schema.places)
            .set({ groupId: defaultGroup.id })
            .where(and(isNull(schema.places.groupId), eq(schema.places.communityPublished, true)));

          await tx
            .update(schema.placeLists)
            .set({ groupId: defaultGroup.id })
            .where(isNull(schema.placeLists.groupId));

          await tx
            .update(schema.savedFilters)
            .set({ groupId: defaultGroup.id })
            .where(isNull(schema.savedFilters.groupId));

          await tx
            .update(schema.occasions)
            .set({ scopeKey: defaultScope })
            .where(eq(schema.occasions.scopeKey, "global"));

          await tx
            .update(schema.tags)
            .set({ scopeKey: defaultScope })
            .where(eq(schema.tags.scopeKey, "global"));
        }
      }
    });

    await logAudit({
      actorUserId: finalActorUserId,
      entityType: "system",
      entityId: finalActorUserId,
      action: "backup_restored",
      metadata: restoredCounts,
    });

    return NextResponse.json({
      success: true,
      message: "Base de datos restaurada correctamente.",
      restoredCounts,
    });
  } catch (err: unknown) {
    console.error("Error al restaurar backup:", err);
    return NextResponse.json(
      { error: "No se pudo restaurar la base de datos. Revisa el formato del archivo." },
      { status: 500 }
    );
  }
}
