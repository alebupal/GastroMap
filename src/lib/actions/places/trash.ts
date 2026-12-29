import { revalidatePath } from "next/cache";
import { and, desc, eq, isNotNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { places, sharingGroups } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { getGroupMembership, getPlacePermissions } from "@/lib/workspace";

export interface TrashPlaceItem {
  id: string;
  name: string;
  city: string | null;
  groupId: string | null;
  groupName: string | null;
  groupIcon: string | null;
  deletedAt: Date;
}

/**
 * Lista los sitios en papelera (purgando automáticamente los que superen 30 días).
 */
export async function getTrashPlacesImpl(groupId?: string | null): Promise<TrashPlaceItem[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  if (groupId) {
    const membership = await getGroupMembership(currentUser.id, groupId);
    if (!membership.isGroupAdmin && currentUser.role !== "admin") return [];
  } else if (currentUser.role !== "admin") {
    return [];
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  await db
    .delete(places)
    .where(and(isNotNull(places.deletedAt), lt(places.deletedAt, thirtyDaysAgo)));

  const rows = await db
    .select({
      id: places.id,
      name: places.name,
      city: places.city,
      groupId: places.groupId,
      groupName: sharingGroups.name,
      groupIcon: sharingGroups.icon,
      deletedAt: places.deletedAt,
    })
    .from(places)
    .leftJoin(sharingGroups, eq(places.groupId, sharingGroups.id))
    .where(
      groupId
        ? and(isNotNull(places.deletedAt), eq(places.groupId, groupId))
        : and(
            isNotNull(places.deletedAt),
            or(isNotNull(places.groupId), eq(places.createdById, currentUser.id))
          )
    )
    .orderBy(desc(places.deletedAt));

  return rows.map((r) => ({
    ...r,
    deletedAt: r.deletedAt!,
  }));
}

export async function restorePlaceImpl(
  placeId: string
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [place] = await db
    .select()
    .from(places)
    .where(and(eq(places.id, placeId), isNotNull(places.deletedAt)))
    .limit(1);

  if (!place) return { error: "Sitio no encontrado en la papelera." };

  const perms = await getPlacePermissions(currentUser, place);
  if (!perms.canDelete) {
    return { error: "No tienes permiso para restaurar este sitio." };
  }

  await db
    .update(places)
    .set({ deletedAt: null, updatedAt: new Date() })
    .where(eq(places.id, placeId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: placeId,
    action: "place_restored",
    metadata: { name: place.name, groupId: place.groupId },
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
}

export async function purgePlaceImpl(
  placeId: string
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return { error: "No autorizado." };

  const [place] = await db
    .select()
    .from(places)
    .where(and(eq(places.id, placeId), isNotNull(places.deletedAt)))
    .limit(1);

  if (!place) return { error: "Sitio no encontrado en la papelera." };

  const perms = await getPlacePermissions(currentUser, place);
  if (!perms.canDelete) {
    return { error: "No tienes permiso para eliminar definitivamente este sitio." };
  }

  await db.delete(places).where(eq(places.id, placeId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "place",
    entityId: placeId,
    action: "place_purged",
    metadata: { name: place.name, groupId: place.groupId },
  });

  revalidatePath("/admin");
  revalidatePath("/group-admin");
  return { success: true };
}
