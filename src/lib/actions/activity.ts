"use server";

import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  groupPolls,
  placeComments,
  places,
  sharingGroups,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getActiveWorkspace } from "@/lib/workspace";

export async function getGroupPulseBadgeAction(): Promise<{
  openPollsCount: number;
  latestActivityAt: string | null;
}> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { openPollsCount: 0, latestActivityAt: null };
  }

  const workspace = await getActiveWorkspace();
  let targetGroupIds: string[] = [];

  if (workspace) {
    if (workspace.mode === "group" && workspace.groupId) {
      targetGroupIds = [workspace.groupId];
    } else if (workspace.mode === "all" && workspace.myGroups.length > 0) {
      targetGroupIds = workspace.myGroups.map((g) => g.id);
    }
  }

  if (targetGroupIds.length === 0) {
    return { openPollsCount: 0, latestActivityAt: null };
  }

  const [[openPollCountRow], [latestPlace], [latestComment], [latestPoll]] =
    await Promise.all([
      db
        .select({ total: count() })
        .from(groupPolls)
        .where(
          and(
            inArray(groupPolls.groupId, targetGroupIds),
            eq(groupPolls.status, "open")
          )
        ),
      db
        .select({ createdAt: places.createdAt })
        .from(places)
        .where(and(inArray(places.groupId, targetGroupIds), isNull(places.deletedAt)))
        .orderBy(desc(places.createdAt))
        .limit(1),
      db
        .select({ createdAt: placeComments.createdAt })
        .from(placeComments)
        .innerJoin(places, eq(placeComments.placeId, places.id))
        .where(and(inArray(places.groupId, targetGroupIds), isNull(places.deletedAt)))
        .orderBy(desc(placeComments.createdAt))
        .limit(1),
      db
        .select({ createdAt: groupPolls.createdAt })
        .from(groupPolls)
        .where(inArray(groupPolls.groupId, targetGroupIds))
        .orderBy(desc(groupPolls.createdAt))
        .limit(1),
    ]);

  const timestamps = [
    latestPlace?.createdAt,
    latestComment?.createdAt,
    latestPoll?.createdAt,
  ]
    .filter((d): d is Date => Boolean(d))
    .map((d) => d.getTime());

  return {
    openPollsCount: Number(openPollCountRow?.total || 0),
    latestActivityAt:
      timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null,
  };
}

export type GroupActivityType = "place" | "comment" | "poll";

export interface GroupActivityItem {
  id: string;
  type: GroupActivityType;
  groupId: string;
  groupName: string | null;
  groupIcon: string | null;
  actorName: string;
  actorUsername: string | null;
  placeId: string | null;
  placeName: string | null;
  placeCity: string | null;
  pollId: string | null;
  pollTitle: string | null;
  pollStatus: "open" | "closed" | null;
  preview: string | null;
  createdAt: string;
}

export async function getGroupActivityAction(limit = 40): Promise<{
  items: GroupActivityItem[];
  error?: string;
}> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { items: [], error: "No autenticado" };
  }

  const workspace = await getActiveWorkspace();
  let targetGroupIds: string[] = [];

  if (workspace) {
    if (workspace.mode === "group" && workspace.groupId) {
      targetGroupIds = [workspace.groupId];
    } else if (workspace.mode === "all" && workspace.myGroups.length > 0) {
      targetGroupIds = workspace.myGroups.map((g) => g.id);
    }
  }

  if (targetGroupIds.length === 0) {
    return { items: [] };
  }

  const safeLimit = Math.min(Math.max(10, limit), 60);

  const [recentPlaces, recentComments, recentPolls] = await Promise.all([
    db
      .select({
        id: places.id,
        name: places.name,
        city: places.city,
        notes: places.notes,
        groupId: places.groupId,
        createdAt: places.createdAt,
        actorName: users.name,
        actorUsername: users.username,
        groupName: sharingGroups.name,
        groupIcon: sharingGroups.icon,
      })
      .from(places)
      .innerJoin(users, eq(places.createdById, users.id))
      .innerJoin(sharingGroups, eq(places.groupId, sharingGroups.id))
      .where(and(inArray(places.groupId, targetGroupIds), isNull(places.deletedAt)))
      .orderBy(desc(places.createdAt))
      .limit(safeLimit),
    db
      .select({
        id: placeComments.id,
        content: placeComments.content,
        createdAt: placeComments.createdAt,
        placeId: places.id,
        placeName: places.name,
        placeCity: places.city,
        groupId: places.groupId,
        actorName: users.name,
        actorUsername: users.username,
        groupName: sharingGroups.name,
        groupIcon: sharingGroups.icon,
      })
      .from(placeComments)
      .innerJoin(places, eq(placeComments.placeId, places.id))
      .innerJoin(users, eq(placeComments.userId, users.id))
      .innerJoin(sharingGroups, eq(places.groupId, sharingGroups.id))
      .where(and(inArray(places.groupId, targetGroupIds), isNull(places.deletedAt)))
      .orderBy(desc(placeComments.createdAt))
      .limit(safeLimit),
    db
      .select({
        id: groupPolls.id,
        title: groupPolls.title,
        status: groupPolls.status,
        groupId: groupPolls.groupId,
        createdAt: groupPolls.createdAt,
        actorName: users.name,
        actorUsername: users.username,
        groupName: sharingGroups.name,
        groupIcon: sharingGroups.icon,
      })
      .from(groupPolls)
      .innerJoin(users, eq(groupPolls.createdById, users.id))
      .innerJoin(sharingGroups, eq(groupPolls.groupId, sharingGroups.id))
      .where(inArray(groupPolls.groupId, targetGroupIds))
      .orderBy(desc(groupPolls.createdAt))
      .limit(20),
  ]);

  const merged: GroupActivityItem[] = [
    ...recentPlaces
      .filter((r) => Boolean(r.groupId))
      .map((r) => ({
        id: `place-${r.id}`,
        type: "place" as const,
        groupId: r.groupId!,
        groupName: r.groupName,
        groupIcon: r.groupIcon,
        actorName: r.actorName,
        actorUsername: r.actorUsername,
        placeId: r.id,
        placeName: r.name,
        placeCity: r.city,
        pollId: null,
        pollTitle: null,
        pollStatus: null,
        preview: r.notes ? r.notes.slice(0, 140) : null,
        createdAt: r.createdAt.toISOString(),
      })),
    ...recentComments
      .filter((r) => Boolean(r.groupId))
      .map((r) => ({
        id: `comment-${r.id}`,
        type: "comment" as const,
        groupId: r.groupId!,
        groupName: r.groupName,
        groupIcon: r.groupIcon,
        actorName: r.actorName,
        actorUsername: r.actorUsername,
        placeId: r.placeId,
        placeName: r.placeName,
        placeCity: r.placeCity,
        pollId: null,
        pollTitle: null,
        pollStatus: null,
        preview: r.content.slice(0, 160),
        createdAt: r.createdAt.toISOString(),
      })),
    ...recentPolls.map((r) => ({
      id: `poll-${r.id}`,
      type: "poll" as const,
      groupId: r.groupId,
      groupName: r.groupName,
      groupIcon: r.groupIcon,
      actorName: r.actorName,
      actorUsername: r.actorUsername,
      placeId: null,
      placeName: null,
      placeCity: null,
      pollId: r.id,
      pollTitle: r.title,
      pollStatus: (r.status === "closed" ? "closed" : "open") as "open" | "closed",
      preview: null,
      createdAt: r.createdAt.toISOString(),
    })),
  ];

  merged.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return { items: merged.slice(0, safeLimit) };
}
