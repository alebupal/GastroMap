import { and, asc, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  placeComments,
  placeDishes,
  placeDishVotes,
  placeLocations,
  placeOccasions,
  places,
  placeTags,
  sharingGroupMembers,
  sharingGroups,
  userPlaces,
  users,
  type Place,
  type PlaceLocation,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { haversineMeters } from "@/lib/place-identity";
import { getActiveWorkspace, getGroupMembership } from "@/lib/workspace";

export interface PlaceWithDetails extends Place {
  createdByName: string;
  createdByUsername?: string | null;
  occasions: string[];
  tags: string[];
  distanceMeters?: number | null;
  isFavorite?: boolean;
  personalStatus?: "pending" | "visited" | null;
  rating?: number | null;
  privateNotes?: string | null;
  commentsCount?: number;
  commentsTexts?: string[];
  commentAuthors?: string[];
  dishes?: Array<{ id: string; name: string; normalizedName: string; votesCount: number }>;
  experienceStatus?: "visited_by_me" | "visited_by_others" | "untried";
  groupName?: string | null;
  groupIcon?: string | null;
  canEdit?: boolean;
  canDelete?: boolean;
  pendingUserIds?: string[];
  visitedUserIds?: string[];
  favoriteUserIds?: string[];
  highRatedUserIds?: string[];
  groupRatingAvg?: number | null;
  groupRatingsCount?: number;
  extraLocations?: PlaceLocation[];
}

export interface CommunityUserSummary {
  id: string;
  name: string;
  username: string | null;
}

export interface UserCoordinates {
  latitude: number;
  longitude: number;
  radiusKm?: number;
}

export async function getCommunityUsersImpl(
  explicitGroupId?: string | null
): Promise<CommunityUserSummary[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  let targetGroupIds: string[] = [];

  if (explicitGroupId !== undefined) {
    if (!explicitGroupId) return [];
    const membership = await getGroupMembership(currentUser.id, explicitGroupId);
    if (!membership.isMember && currentUser.role !== "admin") return [];
    targetGroupIds = [explicitGroupId];
  } else {
    const workspace = await getActiveWorkspace();
    if (!workspace || workspace.mode === "personal") return [];
    if (workspace.mode === "group" && workspace.groupId) {
      targetGroupIds = [workspace.groupId];
    } else if (workspace.mode === "all") {
      targetGroupIds = workspace.myGroups.map((g) => g.id);
    }
  }

  if (targetGroupIds.length === 0) return [];

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
    })
    .from(sharingGroupMembers)
    .innerJoin(users, eq(sharingGroupMembers.userId, users.id))
    .where(
      and(inArray(sharingGroupMembers.groupId, targetGroupIds), eq(users.status, "active"))
    );

  const unique = new Map<string, CommunityUserSummary>();
  for (const r of rows) {
    unique.set(r.id, r);
  }

  return Array.from(unique.values()).sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export async function getAllPlacesImpl(
  userCoords?: UserCoordinates,
  options?: { forceAllForSuperAdmin?: boolean; explicitGroupId?: string | null }
): Promise<PlaceWithDetails[]> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return [];

  const hasCoords =
    userCoords &&
    typeof userCoords.latitude === "number" &&
    typeof userCoords.longitude === "number";

  const distanceExpr = hasCoords
    ? sql<number>`
        CASE 
          WHEN ${places.latitude} IS NOT NULL AND ${places.longitude} IS NOT NULL 
          THEN ST_Distance(
            ST_MakePoint(${places.longitude}, ${places.latitude})::geography,
            ST_MakePoint(${userCoords.longitude}, ${userCoords.latitude})::geography
          )
          ELSE NULL
        END
      `.as("distance_meters")
    : sql<null>`NULL`.as("distance_meters");

  const workspace = await getActiveWorkspace();
  const myGroupsMap = new Map(
    (workspace?.myGroups || []).map((g) => [g.id, g])
  );
  const adminGroupIds = new Set(
    (workspace?.myGroups || [])
      .filter((g) => g.isOwner || g.myRole === "admin")
      .map((g) => g.id)
  );

  const whereConditions = [isNull(places.deletedAt)];

  if (options?.forceAllForSuperAdmin && currentUser.role === "admin") {
    whereConditions.push(
      or(isNotNull(places.groupId), eq(places.createdById, currentUser.id))!
    );
  } else if (options?.explicitGroupId !== undefined) {
    if (options.explicitGroupId === null) {
      whereConditions.push(
        and(isNull(places.groupId), eq(places.createdById, currentUser.id))!
      );
    } else {
      const membership = await getGroupMembership(currentUser.id, options.explicitGroupId);
      if (!membership.isMember && currentUser.role !== "admin") return [];
      whereConditions.push(eq(places.groupId, options.explicitGroupId));
    }
  } else if (workspace) {
    if (workspace.mode === "personal") {
      whereConditions.push(
        and(isNull(places.groupId), eq(places.createdById, currentUser.id))!
      );
    } else if (workspace.mode === "group" && workspace.groupId) {
      whereConditions.push(eq(places.groupId, workspace.groupId));
    } else {
      const myGroupIds = workspace.myGroups.map((g) => g.id);
      if (myGroupIds.length > 0) {
        whereConditions.push(
          or(
            and(isNull(places.groupId), eq(places.createdById, currentUser.id)),
            inArray(places.groupId, myGroupIds)
          )!
        );
      } else {
        whereConditions.push(
          and(isNull(places.groupId), eq(places.createdById, currentUser.id))!
        );
      }
    }
  } else {
    return [];
  }

  if (hasCoords && userCoords.radiusKm && userCoords.radiusKm > 0) {
    const radiusMeters = userCoords.radiusKm * 1000;
    whereConditions.push(
      sql`(
        (${places.latitude} IS NOT NULL AND ${places.longitude} IS NOT NULL AND ST_DWithin(
          ST_MakePoint(${places.longitude}, ${places.latitude})::geography,
          ST_MakePoint(${userCoords.longitude}, ${userCoords.latitude})::geography,
          ${radiusMeters}
        ))
        OR EXISTS (
          SELECT 1 FROM place_locations pl
          WHERE pl.place_id = ${places.id}
            AND pl.latitude IS NOT NULL
            AND pl.longitude IS NOT NULL
            AND ST_DWithin(
              ST_MakePoint(pl.longitude, pl.latitude)::geography,
              ST_MakePoint(${userCoords.longitude}, ${userCoords.latitude})::geography,
              ${radiusMeters}
            )
        )
      )`
    );
  }

  let query = db
    .select({
      place: places,
      createdByName: users.name,
      createdByUsername: users.username,
      groupName: sharingGroups.name,
      groupIcon: sharingGroups.icon,
      distanceMeters: distanceExpr,
    })
    .from(places)
    .innerJoin(users, eq(places.createdById, users.id))
    .leftJoin(sharingGroups, eq(places.groupId, sharingGroups.id));

  if (whereConditions.length > 0) {
    query = query.where(and(...whereConditions)) as typeof query;
  }

  const rows = await query.orderBy(
    hasCoords ? sql`distance_meters ASC NULLS LAST` : desc(places.createdAt)
  );

  if (rows.length === 0) {
    return [];
  }

  const placeIds = rows.map((r) => r.place.id);
  const [
    allUserPlaceRows,
    allOccasionRows,
    allTagRows,
    allCommentRows,
    allLocationRows,
    allDishRows,
    allDishVoteRows,
  ] = await Promise.all([
    db
      .select({
        placeId: userPlaces.placeId,
        userId: userPlaces.userId,
        personalStatus: userPlaces.personalStatus,
        rating: userPlaces.rating,
        favorite: userPlaces.favorite,
        privateNotes: userPlaces.privateNotes,
      })
      .from(userPlaces)
      .where(inArray(userPlaces.placeId, placeIds)),
    db
      .select({
        placeId: placeOccasions.placeId,
        occasion: placeOccasions.occasion,
      })
      .from(placeOccasions)
      .where(inArray(placeOccasions.placeId, placeIds)),
    db
      .select({
        placeId: placeTags.placeId,
        tag: placeTags.tag,
      })
      .from(placeTags)
      .where(inArray(placeTags.placeId, placeIds)),
    db
      .select({
        placeId: placeComments.placeId,
        content: sql<string>`left(${placeComments.content}, 240)`,
        authorName: users.name,
        authorUsername: users.username,
      })
      .from(placeComments)
      .leftJoin(users, eq(placeComments.userId, users.id))
      .where(inArray(placeComments.placeId, placeIds)),
    db
      .select()
      .from(placeLocations)
      .where(inArray(placeLocations.placeId, placeIds))
      .orderBy(asc(placeLocations.createdAt)),
    db
      .select({
        id: placeDishes.id,
        placeId: placeDishes.placeId,
        name: placeDishes.name,
        normalizedName: placeDishes.normalizedName,
        createdAt: placeDishes.createdAt,
      })
      .from(placeDishes)
      .where(inArray(placeDishes.placeId, placeIds)),
    db
      .select({
        dishId: placeDishVotes.dishId,
      })
      .from(placeDishVotes)
      .innerJoin(placeDishes, eq(placeDishVotes.dishId, placeDishes.id))
      .where(inArray(placeDishes.placeId, placeIds)),
  ]);

  const dishVotesCountById = new Map<string, number>();
  for (const v of allDishVoteRows) {
    dishVotesCountById.set(v.dishId, (dishVotesCountById.get(v.dishId) || 0) + 1);
  }

  const dishesByPlace = new Map<
    string,
    Array<{ id: string; name: string; normalizedName: string; votesCount: number }>
  >();
  for (const d of allDishRows) {
    const list = dishesByPlace.get(d.placeId) || [];
    list.push({
      id: d.id,
      name: d.name,
      normalizedName: d.normalizedName,
      votesCount: dishVotesCountById.get(d.id) || 0,
    });
    dishesByPlace.set(d.placeId, list);
  }
  for (const [, list] of dishesByPlace) {
    list.sort((a, b) => b.votesCount - a.votesCount || a.name.localeCompare(b.name));
  }

  const pendingUsersByPlace = new Map<string, string[]>();
  const visitedUsersByPlace = new Map<string, string[]>();
  const favoriteUsersByPlace = new Map<string, string[]>();
  const highRatedUsersByPlace = new Map<string, string[]>();
  const ratingSumByPlace = new Map<string, number>();
  const ratingCountByPlace = new Map<string, number>();
  const myInteractionByPlace = new Map<
    string,
    {
      favorite: boolean;
      personalStatus: "pending" | "visited" | null;
      rating: number | null;
      privateNotes: string | null;
    }
  >();

  for (const row of allUserPlaceRows) {
    if (row.personalStatus === "pending") {
      const list = pendingUsersByPlace.get(row.placeId) || [];
      list.push(row.userId);
      pendingUsersByPlace.set(row.placeId, list);
    }
    if (row.personalStatus === "visited" || (row.rating !== null && row.rating > 0)) {
      const list = visitedUsersByPlace.get(row.placeId) || [];
      list.push(row.userId);
      visitedUsersByPlace.set(row.placeId, list);
    }
    if (row.favorite) {
      const list = favoriteUsersByPlace.get(row.placeId) || [];
      list.push(row.userId);
      favoriteUsersByPlace.set(row.placeId, list);
    }
    if (row.rating !== null && row.rating >= 8) {
      const list = highRatedUsersByPlace.get(row.placeId) || [];
      list.push(row.userId);
      highRatedUsersByPlace.set(row.placeId, list);
    }
    if (row.rating !== null && row.rating > 0) {
      ratingSumByPlace.set(row.placeId, (ratingSumByPlace.get(row.placeId) || 0) + row.rating);
      ratingCountByPlace.set(row.placeId, (ratingCountByPlace.get(row.placeId) || 0) + 1);
    }
    if (row.userId === currentUser.id) {
      myInteractionByPlace.set(row.placeId, {
        favorite: row.favorite,
        personalStatus: row.personalStatus as "pending" | "visited" | null,
        rating: row.rating,
        privateNotes: row.privateNotes,
      });
    }
  }

  const occasionsByPlace = new Map<string, string[]>();
  for (const row of allOccasionRows) {
    const list = occasionsByPlace.get(row.placeId) || [];
    list.push(row.occasion);
    occasionsByPlace.set(row.placeId, list);
  }

  const tagsByPlace = new Map<string, string[]>();
  for (const row of allTagRows) {
    const list = tagsByPlace.get(row.placeId) || [];
    list.push(row.tag);
    tagsByPlace.set(row.placeId, list);
  }

  const commentsByPlace = new Map<
    string,
    Array<{ content: string; authorName: string | null; authorUsername: string | null }>
  >();
  for (const row of allCommentRows) {
    const list = commentsByPlace.get(row.placeId) || [];
    list.push({
      content: row.content,
      authorName: row.authorName,
      authorUsername: row.authorUsername,
    });
    commentsByPlace.set(row.placeId, list);
  }

  const locationsByPlace = new Map<string, PlaceLocation[]>();
  for (const row of allLocationRows) {
    const list = locationsByPlace.get(row.placeId) || [];
    list.push(row);
    locationsByPlace.set(row.placeId, list);
  }

  const placesWithDetails: PlaceWithDetails[] = rows.map(
    ({ place, createdByName, createdByUsername, groupName, groupIcon, distanceMeters }) => {
      const occs = occasionsByPlace.get(place.id) || [];
      const placeTagList = tagsByPlace.get(place.id) || [];
      const comments = commentsByPlace.get(place.id) || [];
      const extraLocations = locationsByPlace.get(place.id) || [];
      const myInteraction = myInteractionByPlace.get(place.id);

      let minDistanceMeters: number | null =
        distanceMeters !== null && distanceMeters !== undefined
          ? Math.round(Number(distanceMeters))
          : null;
      if (hasCoords && extraLocations.length > 0) {
        for (const loc of extraLocations) {
          if (loc.latitude != null && loc.longitude != null) {
            const locDist = Math.round(
              haversineMeters(
                userCoords.latitude,
                userCoords.longitude,
                loc.latitude,
                loc.longitude
              )
            );
            if (minDistanceMeters === null || locDist < minDistanceMeters) {
              minDistanceMeters = locDist;
            }
          }
        }
      }

      const isFavorite = myInteraction?.favorite ?? false;
      const personalStatus = myInteraction?.personalStatus ?? null;
      const rating = myInteraction?.rating ?? null;
      const privateNotes = myInteraction?.privateNotes ?? null;

      const placeVisitedUserIds = visitedUsersByPlace.get(place.id) || [];
      const placePendingUserIds = pendingUsersByPlace.get(place.id) || [];
      const placeFavoriteUserIds = favoriteUsersByPlace.get(place.id) || [];
      const placeHighRatedUserIds = highRatedUsersByPlace.get(place.id) || [];
      let experienceStatus: "visited_by_me" | "visited_by_others" | "untried" = "untried";

      if (personalStatus === "visited" || (rating !== null && rating > 0)) {
        experienceStatus = "visited_by_me";
      } else if (placeVisitedUserIds.length > 0) {
        experienceStatus = "visited_by_others";
      }

      const isAuthor = place.createdById === currentUser.id;
      const isGroupAdmin = Boolean(place.groupId && adminGroupIds.has(place.groupId));
      const isSuperAdmin = currentUser.role === "admin";
      const canEdit = !place.groupId
        ? isAuthor || isSuperAdmin
        : isAuthor || isGroupAdmin || isSuperAdmin;
      const canDelete = canEdit;

      const effectiveGroupName =
        groupName || (place.groupId ? myGroupsMap.get(place.groupId)?.name || null : null);
      const effectiveGroupIcon =
        groupIcon || (place.groupId ? myGroupsMap.get(place.groupId)?.icon || "🍻" : null);

      return {
        ...place,
        createdByName,
        createdByUsername:
          createdByUsername ||
          (createdByName ? createdByName.toLowerCase().replace(/\s+/g, "") : null),
        occasions: occs,
        tags: placeTagList,
        extraLocations,
        distanceMeters: minDistanceMeters,
        isFavorite,
        personalStatus,
        rating,
        privateNotes,
        commentsCount: comments.length,
        dishes: dishesByPlace.get(place.id) || [],
        commentsTexts: comments.map((c) => c.content).filter(Boolean),
        commentAuthors: Array.from(
          new Set(
            comments
              .flatMap((c) => [
                c.authorName || "",
                c.authorUsername || "",
                c.authorUsername ? `@${c.authorUsername}` : "",
              ])
              .filter(Boolean)
          )
        ),
        experienceStatus,
        groupName: effectiveGroupName,
        groupIcon: effectiveGroupIcon,
        canEdit,
        canDelete,
        pendingUserIds: placePendingUserIds,
        visitedUserIds: placeVisitedUserIds,
        favoriteUserIds: placeFavoriteUserIds,
        highRatedUserIds: placeHighRatedUserIds,
        groupRatingsCount: ratingCountByPlace.get(place.id) || 0,
        groupRatingAvg:
          (ratingCountByPlace.get(place.id) || 0) >= 2
            ? Math.round(
                ((ratingSumByPlace.get(place.id) || 0) / (ratingCountByPlace.get(place.id) || 1)) * 10
              ) / 10
            : null,
      };
    }
  );

  return placesWithDetails;
}
