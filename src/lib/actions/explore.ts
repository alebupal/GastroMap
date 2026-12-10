"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  placeListItems,
  placeLists,
  placeListVotes,
  places,
  sharingGroups,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isExploreListsEnabled } from "@/lib/actions/settings";
import {
  sortAndFilterExploreLists,
  type ExplorePublicListEntry,
  type ExploreSortMode,
  type ExploreTimeRange,
} from "@/lib/explore-lists";

/**
 * Obtiene las listas públicas compartidas de toda la instancia con conteo de votos Up,
 * votos dentro de la ventana temporal, resumen de paradas e indicador de voto del usuario.
 */
export async function getPublicExploreListsAction(options?: {
  sort?: ExploreSortMode;
  range?: ExploreTimeRange;
  query?: string;
  onlyItinerary?: boolean;
}): Promise<{
  enabled: boolean;
  lists: ExplorePublicListEntry[];
  error?: string;
}> {
  const [currentUser, enabled] = await Promise.all([
    getCurrentUser(),
    isExploreListsEnabled(),
  ]);

  if (!currentUser) {
    return { enabled, lists: [], error: "No autenticado" };
  }

  if (!enabled) {
    return { enabled: false, lists: [] };
  }

  const publicRows = await db
    .select({
      id: placeLists.id,
      name: placeLists.name,
      description: placeLists.description,
      icon: placeLists.icon,
      shareSlug: placeLists.shareSlug,
      createdAt: placeLists.createdAt,
      authorName: users.name,
      authorUsername: users.username,
      groupName: sharingGroups.name,
      groupIcon: sharingGroups.icon,
    })
    .from(placeLists)
    .innerJoin(users, eq(placeLists.ownerId, users.id))
    .leftJoin(sharingGroups, eq(placeLists.groupId, sharingGroups.id))
    .where(
      and(
        eq(placeLists.isPublic, true),
        eq(placeLists.isAuto, false),
        isNotNull(placeLists.shareSlug)
      )
    )
    .orderBy(desc(placeLists.createdAt));

  if (publicRows.length === 0) {
    return { enabled: true, lists: [] };
  }

  const listIds = publicRows.map((row) => row.id);

  const [itemRows, voteRows] = await Promise.all([
    db
      .select({
        listId: placeListItems.listId,
        dayLabel: placeListItems.dayLabel,
        placeName: places.name,
        city: places.city,
      })
      .from(placeListItems)
      .innerJoin(places, eq(placeListItems.placeId, places.id))
      .where(and(inArray(placeListItems.listId, listIds), isNull(places.deletedAt)))
      .orderBy(placeListItems.position, placeListItems.createdAt),
    db
      .select({
        listId: placeListVotes.listId,
        userId: placeListVotes.userId,
        createdAt: placeListVotes.createdAt,
      })
      .from(placeListVotes)
      .where(inArray(placeListVotes.listId, listIds)),
  ]);

  const itemsByList = new Map<
    string,
    { stopsCount: number; days: Set<string>; cities: string[]; previewNames: string[] }
  >();
  for (const item of itemRows) {
    const bucket = itemsByList.get(item.listId) ?? {
      stopsCount: 0,
      days: new Set<string>(),
      cities: [],
      previewNames: [],
    };
    bucket.stopsCount += 1;
    if (item.dayLabel?.trim()) {
      bucket.days.add(item.dayLabel.trim());
    }
    if (item.city?.trim() && !bucket.cities.includes(item.city.trim()) && bucket.cities.length < 4) {
      bucket.cities.push(item.city.trim());
    }
    if (item.placeName?.trim() && bucket.previewNames.length < 3) {
      bucket.previewNames.push(item.placeName.trim());
    }
    itemsByList.set(item.listId, bucket);
  }

  const range = options?.range ?? "all";
  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;
  const windowMs =
    range === "day"
      ? dayMs
      : range === "week"
      ? 7 * dayMs
      : range === "month"
      ? 30 * dayMs
      : range === "year"
      ? 365 * dayMs
      : null;
  const minVoteMs = windowMs !== null ? now.getTime() - windowMs : null;

  const votesByList = new Map<
    string,
    { total: number; inRange: number; userHasVoted: boolean }
  >();
  for (const vote of voteRows) {
    const bucket = votesByList.get(vote.listId) ?? {
      total: 0,
      inRange: 0,
      userHasVoted: false,
    };
    bucket.total += 1;
    if (minVoteMs === null || new Date(vote.createdAt).getTime() >= minVoteMs) {
      bucket.inRange += 1;
    }
    if (vote.userId === currentUser.id) {
      bucket.userHasVoted = true;
    }
    votesByList.set(vote.listId, bucket);
  }

  const enriched: ExplorePublicListEntry[] = publicRows
    .filter((row) => Boolean(row.shareSlug))
    .map((row) => {
      const meta = itemsByList.get(row.id);
      const votes = votesByList.get(row.id);
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        icon: row.icon || "bookmark",
        shareSlug: row.shareSlug!,
        createdAt: row.createdAt.toISOString(),
        authorName: row.authorName,
        authorUsername: row.authorUsername,
        groupName: row.groupName,
        groupIcon: row.groupIcon,
        stopsCount: meta?.stopsCount ?? 0,
        hasItinerary: (meta?.days.size ?? 0) > 0,
        daysCount: meta?.days.size ?? 0,
        cities: meta?.cities ?? [],
        previewNames: meta?.previewNames ?? [],
        upvotesCount: votes?.total ?? 0,
        votesInRange: votes?.inRange ?? 0,
        userHasVoted: votes?.userHasVoted ?? false,
      };
    });

  return {
    enabled: true,
    lists: sortAndFilterExploreLists(enriched, {
      sort: options?.sort,
      range: options?.range,
      query: options?.query,
      onlyItinerary: options?.onlyItinerary,
      now,
    }),
  };
}

/**
 * Alterna el voto positivo (Up / Like) de la cuenta actual sobre una lista pública.
 */
export async function togglePublicListUpvoteAction(listId: string): Promise<{
  voted?: boolean;
  upvotesCount?: number;
  error?: string;
}> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para votar listas públicas." };
  }

  const [targetList] = await db
    .select({
      id: placeLists.id,
      isPublic: placeLists.isPublic,
      shareSlug: placeLists.shareSlug,
    })
    .from(placeLists)
    .where(eq(placeLists.id, listId))
    .limit(1);

  if (!targetList || !targetList.isPublic) {
    return { error: "La lista pública ya no está disponible." };
  }

  const [existingVote] = await db
    .select({ id: placeListVotes.id })
    .from(placeListVotes)
    .where(
      and(eq(placeListVotes.listId, listId), eq(placeListVotes.userId, currentUser.id))
    )
    .limit(1);

  let voted = false;
  if (existingVote) {
    await db.delete(placeListVotes).where(eq(placeListVotes.id, existingVote.id));
    voted = false;
  } else {
    await db
      .insert(placeListVotes)
      .values({ listId, userId: currentUser.id })
      .onConflictDoNothing();
    voted = true;
  }

  const allVotes = await db
    .select({ id: placeListVotes.id })
    .from(placeListVotes)
    .where(eq(placeListVotes.listId, listId));

  revalidatePath("/explore");
  if (targetList.shareSlug) {
    revalidatePath(`/guide/${targetList.shareSlug}`);
  }

  return {
    voted,
    upvotesCount: allVotes.length,
  };
}
