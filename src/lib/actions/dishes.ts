"use server";

import { revalidatePath } from "next/cache";
import { eq, and, inArray } from "drizzle-orm";
import { db } from "@/db";
import { places, placeDishes, placeDishVotes, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { getPlacePermissions } from "@/lib/workspace";
import {
  dishNameSchema,
  normalizeDishName,
  sortDishesByVotes,
  type PlaceDishItem,
} from "@/lib/dishes";

/**
 * Obtiene la lista de platos recomendados («Qué pedir») de un establecimiento
 * ordenada por número de votos (+1) descendente.
 */
export async function getPlaceDishesAction(placeId: string): Promise<PlaceDishItem[]> {
  const user = await getCurrentUser();
  if (!user) return [];

  const [place] = await db.select().from(places).where(eq(places.id, placeId)).limit(1);
  if (!place) return [];

  const perms = await getPlacePermissions(user, place);
  if (!perms.canRead) return [];

  const dishRows = await db
    .select({
      id: placeDishes.id,
      placeId: placeDishes.placeId,
      name: placeDishes.name,
      createdById: placeDishes.createdById,
      createdAt: placeDishes.createdAt,
      authorName: users.name,
    })
    .from(placeDishes)
    .leftJoin(users, eq(placeDishes.createdById, users.id))
    .where(eq(placeDishes.placeId, placeId));

  if (dishRows.length === 0) return [];

  const dishIds = dishRows.map((d) => d.id);
  const voteRows = await db
    .select({
      dishId: placeDishVotes.dishId,
      userId: placeDishVotes.userId,
    })
    .from(placeDishVotes)
    .where(inArray(placeDishVotes.dishId, dishIds));

  const countsByDish = new Map<string, number>();
  const myVotes = new Set<string>();
  for (const v of voteRows) {
    countsByDish.set(v.dishId, (countsByDish.get(v.dishId) ?? 0) + 1);
    if (v.userId === user.id) myVotes.add(v.dishId);
  }

  return sortDishesByVotes(
    dishRows.map((d) => ({
      id: d.id,
      placeId: d.placeId,
      name: d.name,
      votesCount: countsByDish.get(d.id) ?? 0,
      votedByMe: myVotes.has(d.id),
      createdById: d.createdById,
      authorName: d.authorName || "Miembro",
      createdAt: d.createdAt,
    }))
  );
}

/**
 * Añade un plato estrella recomendado a un establecimiento (o suma +1 si ya existía).
 */
export async function addPlaceDishAction(placeId: string, rawName: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "No autenticado" };

  const parsed = dishNameSchema.safeParse(rawName);
  if (!parsed.success) {
    const code = parsed.error.issues[0]?.message;
    return {
      error:
        code === "dish_too_long"
          ? "El nombre del plato no puede superar 120 caracteres."
          : "Escribe al menos 2 caracteres para el plato.",
    };
  }

  const cleanName = parsed.data.replace(/\s+/g, " ");
  const normalizedName = normalizeDishName(cleanName);
  if (normalizedName.length < 2) {
    return { error: "Escribe un nombre válido para el plato." };
  }

  const [place] = await db.select().from(places).where(eq(places.id, placeId)).limit(1);
  if (!place) return { error: "Establecimiento no encontrado." };

  const perms = await getPlacePermissions(user, place);
  if (!perms.canRead) return { error: "No tienes acceso a este establecimiento." };

  const [existing] = await db
    .select()
    .from(placeDishes)
    .where(and(eq(placeDishes.placeId, placeId), eq(placeDishes.normalizedName, normalizedName)))
    .limit(1);

  if (existing) {
    await db
      .insert(placeDishVotes)
      .values({ dishId: existing.id, userId: user.id })
      .onConflictDoNothing();

    const dishes = await getPlaceDishesAction(placeId);
    revalidatePath("/");
    return { success: true, alreadyExisted: true, dishId: existing.id, dishes };
  }

  const [created] = await db
    .insert(placeDishes)
    .values({
      placeId,
      name: cleanName,
      normalizedName,
      createdById: user.id,
    })
    .returning();

  await db
    .insert(placeDishVotes)
    .values({ dishId: created.id, userId: user.id })
    .onConflictDoNothing();

  await logAudit({
    actorUserId: user.id,
    entityType: "place",
    entityId: placeId,
    action: "place_dish_added",
    metadata: { dishId: created.id, dishName: cleanName },
  });

  const dishes = await getPlaceDishesAction(placeId);
  revalidatePath("/");
  return { success: true, alreadyExisted: false, dishId: created.id, dishes };
}

/**
 * Alterna el voto +1 del usuario actual sobre un plato recomendado.
 */
export async function togglePlaceDishVoteAction(dishId: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "No autenticado" };

  const [dish] = await db.select().from(placeDishes).where(eq(placeDishes.id, dishId)).limit(1);
  if (!dish) return { error: "Plato no encontrado." };

  const [place] = await db.select().from(places).where(eq(places.id, dish.placeId)).limit(1);
  if (!place) return { error: "Establecimiento no encontrado." };

  const perms = await getPlacePermissions(user, place);
  if (!perms.canRead) return { error: "No tienes acceso a este establecimiento." };

  const [existingVote] = await db
    .select()
    .from(placeDishVotes)
    .where(and(eq(placeDishVotes.dishId, dishId), eq(placeDishVotes.userId, user.id)))
    .limit(1);

  if (existingVote) {
    await db
      .delete(placeDishVotes)
      .where(and(eq(placeDishVotes.dishId, dishId), eq(placeDishVotes.userId, user.id)));
  } else {
    await db
      .insert(placeDishVotes)
      .values({ dishId, userId: user.id })
      .onConflictDoNothing();
  }

  const dishes = await getPlaceDishesAction(dish.placeId);
  revalidatePath("/");
  return { success: true, votedByMe: !existingVote, dishes };
}

/**
 * Elimina un plato recomendado (solo su autor o un administrador del espacio/sistema).
 */
export async function deletePlaceDishAction(dishId: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "No autenticado" };

  const [dish] = await db.select().from(placeDishes).where(eq(placeDishes.id, dishId)).limit(1);
  if (!dish) return { error: "Plato no encontrado." };

  const [place] = await db.select().from(places).where(eq(places.id, dish.placeId)).limit(1);
  if (!place) return { error: "Establecimiento no encontrado." };

  const perms = await getPlacePermissions(user, place);
  const canRemove =
    user.role === "admin" ||
    perms.canDelete ||
    (dish.createdById === user.id &&
      (!place.groupId || perms.canRead));

  if (!canRemove) {
    return { error: "No tienes permisos para eliminar este plato." };
  }

  await db.delete(placeDishes).where(eq(placeDishes.id, dishId));

  const dishes = await getPlaceDishesAction(dish.placeId);
  revalidatePath("/");
  return { success: true, dishes };
}
