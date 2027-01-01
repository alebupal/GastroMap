import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { places, placeMatchDismissals } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { getGroupMembership } from "@/lib/workspace";
import { canonicalPairIds, type PlaceMatchDismissalKind } from "@/lib/place-identity";

export interface DismissedPlaceMatch {
  placeAId: string;
  placeBId: string;
  kind: PlaceMatchDismissalKind;
}

/**
 * Obtiene los pares de coincidencias omitidas en Salud de datos cuyos dos locales
 * pertenecen al conjunto de sitios consultado.
 */
export async function getDismissedPlaceMatchesForPlacesImpl(
  placeIds: string[]
): Promise<DismissedPlaceMatch[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];
  const safeIds = Array.from(new Set(placeIds.map((id) => String(id || "").trim()).filter(Boolean))).slice(0, 2000);
  if (safeIds.length === 0) return [];
  try {
    const rows = await db
      .select({
        placeAId: placeMatchDismissals.placeAId,
        placeBId: placeMatchDismissals.placeBId,
        kind: placeMatchDismissals.kind,
      })
      .from(placeMatchDismissals)
      .where(
        and(
          inArray(placeMatchDismissals.placeAId, safeIds),
          inArray(placeMatchDismissals.placeBId, safeIds)
        )
      );

    return rows.map((r) => ({
      placeAId: r.placeAId,
      placeBId: r.placeBId,
      kind: r.kind === "duplicate" ? "duplicate" : "same_name",
    }));
  } catch {
    return [];
  }
}

async function canAdministerHealthPair(
  currentUserId: string,
  isGlobalAdmin: boolean,
  pA: { id: string; groupId: string | null; createdById: string } | undefined,
  pB: { id: string; groupId: string | null; createdById: string } | undefined,
  groupAdminCache: Map<string, boolean>
): Promise<boolean> {
  if (!pA || !pB) return false;
  if (pA.groupId !== pB.groupId) return false;
  if (pA.groupId === null && pA.createdById !== pB.createdById) return false;

  if (isGlobalAdmin) return true;
  if (pA.groupId === null) {
    return pA.createdById === currentUserId;
  }

  const cached = groupAdminCache.get(pA.groupId);
  if (cached !== undefined) return cached;
  const membership = await getGroupMembership(currentUserId, pA.groupId);
  groupAdminCache.set(pA.groupId, membership.isGroupAdmin);
  return membership.isGroupAdmin;
}

/**
 * Omite de forma persistente uno o varios pares de coincidencias (mismo nombre o duplicado)
 * para que dejen de aparecer en Salud de datos para los administradores del espacio.
 */
export async function dismissPlaceHealthMatchesImpl(
  pairs: Array<{ placeAId: string; placeBId: string; kind: PlaceMatchDismissalKind }>
): Promise<{ success?: boolean; dismissed?: DismissedPlaceMatch[]; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión" };
  }

  const validInput = pairs.filter(
    (p) =>
      p.placeAId &&
      p.placeBId &&
      p.placeAId !== p.placeBId &&
      (p.kind === "same_name" || p.kind === "duplicate")
  );
  if (validInput.length === 0) {
    return { error: "No hay coincidencias válidas para omitir" };
  }

  const uniquePlaceIds = Array.from(
    new Set(validInput.flatMap((p) => [p.placeAId, p.placeBId]))
  );
  const placeRows = await db
    .select({
      id: places.id,
      groupId: places.groupId,
      createdById: places.createdById,
    })
    .from(places)
    .where(inArray(places.id, uniquePlaceIds));

  const placeMap = new Map(placeRows.map((p) => [p.id, p]));
  const isGlobalAdmin = currentUser.role === "admin";
  const groupAdminCache = new Map<string, boolean>();
  const canonicalMap = new Map<string, DismissedPlaceMatch>();

  for (const item of validInput) {
    const pA = placeMap.get(item.placeAId);
    const pB = placeMap.get(item.placeBId);
    const allowed = await canAdministerHealthPair(
      currentUser.id,
      isGlobalAdmin,
      pA,
      pB,
      groupAdminCache
    );
    if (!allowed) {
      return { error: "No tienes permisos para omitir esta coincidencia" };
    }
    const [a, b] = canonicalPairIds(item.placeAId, item.placeBId);
    canonicalMap.set(`${a}::${b}::${item.kind}`, {
      placeAId: a,
      placeBId: b,
      kind: item.kind,
    });
  }

  const canonicalPairs = Array.from(canonicalMap.values());
  if (canonicalPairs.length === 0) {
    return { error: "No hay coincidencias válidas para omitir" };
  }

  await db
    .insert(placeMatchDismissals)
    .values(
      canonicalPairs.map((pair) => ({
        placeAId: pair.placeAId,
        placeBId: pair.placeBId,
        kind: pair.kind,
        dismissedById: currentUser.id,
      }))
    )
    .onConflictDoNothing();

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: canonicalPairs[0].placeAId,
    action: "place_health_match_dismissed",
    metadata: { count: canonicalPairs.length, pairs: canonicalPairs },
  });

  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true, dismissed: canonicalPairs };
}

/**
 * Restaura un par previamente omitido en Salud de datos para que vuelva a evaluarse.
 */
export async function restorePlaceHealthMatchImpl(
  placeAId: string,
  placeBId: string,
  kind: PlaceMatchDismissalKind
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión" };
  }
  if (!placeAId || !placeBId || placeAId === placeBId) {
    return { error: "Par de sitios no válido" };
  }
  if (kind !== "same_name" && kind !== "duplicate") {
    return { error: "Tipo de coincidencia no válido" };
  }

  const isGlobalAdmin = currentUser.role === "admin";
  if (!isGlobalAdmin) {
    const placeRows = await db
      .select({
        id: places.id,
        groupId: places.groupId,
        createdById: places.createdById,
      })
      .from(places)
      .where(inArray(places.id, [placeAId, placeBId]));
    const placeMap = new Map(placeRows.map((p) => [p.id, p]));
    const allowed = await canAdministerHealthPair(
      currentUser.id,
      false,
      placeMap.get(placeAId),
      placeMap.get(placeBId),
      new Map<string, boolean>()
    );
    if (!allowed) {
      return { error: "No tienes permisos para restaurar esta coincidencia" };
    }
  }

  const [a, b] = canonicalPairIds(placeAId, placeBId);
  await db
    .delete(placeMatchDismissals)
    .where(
      and(
        eq(placeMatchDismissals.placeAId, a),
        eq(placeMatchDismissals.placeBId, b),
        eq(placeMatchDismissals.kind, kind)
      )
    );

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: a,
    action: "place_health_match_restored",
    metadata: { placeAId: a, placeBId: b, kind },
  });

  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
}
