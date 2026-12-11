"use server";

import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  groupPollOptions,
  groupPolls,
  groupPollVotes,
  places,
  sharingGroups,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getActiveWorkspace, getGroupMembership } from "@/lib/workspace";
import { logAudit } from "@/lib/audit";
import { sendPushNotificationToGroup } from "@/lib/push";

export interface GroupPollOptionDetail {
  id: string;
  placeId: string;
  placeName: string;
  placeCity: string | null;
  placeAddress: string | null;
  placePriceRange: string;
  placeLatitude: number | null;
  placeLongitude: number | null;
  placeGoogleMapsUrl: string | null;
  votesCount: number;
  hasVoted: boolean;
  voters: Array<{ userId: string; name: string; username: string | null }>;
}

export interface GroupPollSummary {
  id: string;
  groupId: string;
  groupName: string | null;
  groupIcon: string | null;
  title: string;
  allowMultiple: boolean;
  status: "open" | "closed";
  createdById: string;
  createdByName: string;
  createdAt: string;
  closedAt: string | null;
  totalVotes: number;
  uniqueVotersCount: number;
  canManage: boolean;
  options: GroupPollOptionDetail[];
}

export async function getGroupPollsAction(
  explicitGroupId?: string | null,
  focusPollId?: string | null
): Promise<{
  polls: GroupPollSummary[];
  activeGroupId: string | null;
  activeGroupName: string | null;
  error?: string;
}> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { polls: [], activeGroupId: null, activeGroupName: null, error: "No autenticado" };
  }

  const workspace = await getActiveWorkspace();
  let targetGroupIds: string[] = [];
  let activeGroupId: string | null = null;
  let activeGroupName: string | null = null;

  if (explicitGroupId) {
    const membership = await getGroupMembership(currentUser.id, explicitGroupId);
    if (!membership.isMember && currentUser.role !== "admin") {
      return {
        polls: [],
        activeGroupId: null,
        activeGroupName: null,
        error: "No tienes acceso a este grupo.",
      };
    }
    targetGroupIds = [explicitGroupId];
    activeGroupId = explicitGroupId;
    activeGroupName =
      workspace?.myGroups.find((g) => g.id === explicitGroupId)?.name || null;
  } else if (workspace) {
    if (workspace.mode === "group" && workspace.groupId) {
      targetGroupIds = [workspace.groupId];
      activeGroupId = workspace.groupId;
      activeGroupName = workspace.group?.name || null;
    } else if (workspace.mode === "all" && workspace.myGroups.length > 0) {
      targetGroupIds = workspace.myGroups.map((g) => g.id);
    }
  }

  if (focusPollId) {
    const [focusPoll] = await db
      .select({ groupId: groupPolls.groupId })
      .from(groupPolls)
      .where(eq(groupPolls.id, focusPollId))
      .limit(1);

    if (focusPoll && !targetGroupIds.includes(focusPoll.groupId)) {
      const isMemberInWorkspace = (workspace?.myGroups || []).some(
        (g) => g.id === focusPoll.groupId
      );
      let hasAccess = isMemberInWorkspace || currentUser.role === "admin";
      if (!hasAccess) {
        const membership = await getGroupMembership(currentUser.id, focusPoll.groupId);
        hasAccess = membership.isMember;
      }
      if (hasAccess) {
        targetGroupIds = [...targetGroupIds, focusPoll.groupId];
      }
    }
  }

  if (targetGroupIds.length === 0) {
    return { polls: [], activeGroupId: null, activeGroupName: null };
  }

  const adminGroupIds = new Set(
    (workspace?.myGroups || [])
      .filter((g) => g.isOwner || g.myRole === "admin")
      .map((g) => g.id)
  );
  const groupInfoMap = new Map(
    (workspace?.myGroups || []).map((g) => [g.id, { name: g.name, icon: g.icon }])
  );

  const pollRows = await db
    .select({
      poll: groupPolls,
      creatorName: users.name,
      groupName: sharingGroups.name,
      groupIcon: sharingGroups.icon,
    })
    .from(groupPolls)
    .innerJoin(users, eq(groupPolls.createdById, users.id))
    .innerJoin(sharingGroups, eq(groupPolls.groupId, sharingGroups.id))
    .where(inArray(groupPolls.groupId, targetGroupIds))
    .orderBy(desc(groupPolls.status), desc(groupPolls.createdAt))
    .limit(30);

  if (pollRows.length === 0) {
    return { polls: [], activeGroupId, activeGroupName };
  }

  const pollIds = pollRows.map((r) => r.poll.id);

  const [optionRows, voteRows] = await Promise.all([
    db
      .select({
        option: groupPollOptions,
        placeName: places.name,
        placeCity: places.city,
        placeAddress: places.address,
        placePriceRange: places.priceRange,
        placeLatitude: places.latitude,
        placeLongitude: places.longitude,
        placeGoogleMapsUrl: places.googleMapsUrl,
      })
      .from(groupPollOptions)
      .innerJoin(places, eq(groupPollOptions.placeId, places.id))
      .where(and(inArray(groupPollOptions.pollId, pollIds), isNull(places.deletedAt))),
    db
      .select({
        vote: groupPollVotes,
        voterName: users.name,
        voterUsername: users.username,
      })
      .from(groupPollVotes)
      .innerJoin(users, eq(groupPollVotes.userId, users.id))
      .where(inArray(groupPollVotes.pollId, pollIds)),
  ]);

  const votesByOption = new Map<
    string,
    Array<{ userId: string; name: string; username: string | null }>
  >();
  const votersByPoll = new Map<string, Set<string>>();

  for (const row of voteRows) {
    const list = votesByOption.get(row.vote.optionId) || [];
    list.push({
      userId: row.vote.userId,
      name: row.voterName,
      username: row.voterUsername,
    });
    votesByOption.set(row.vote.optionId, list);

    const pollVoters = votersByPoll.get(row.vote.pollId) || new Set<string>();
    pollVoters.add(row.vote.userId);
    votersByPoll.set(row.vote.pollId, pollVoters);
  }

  const optionsByPoll = new Map<
    string,
    Array<{ position: number; detail: GroupPollOptionDetail }>
  >();
  for (const row of optionRows) {
    const voters = votesByOption.get(row.option.id) || [];
    const list = optionsByPoll.get(row.option.pollId) || [];
    list.push({
      position: row.option.position,
      detail: {
        id: row.option.id,
        placeId: row.option.placeId,
        placeName: row.placeName,
        placeCity: row.placeCity,
        placeAddress: row.placeAddress,
        placePriceRange: row.placePriceRange,
        placeLatitude: row.placeLatitude,
        placeLongitude: row.placeLongitude,
        placeGoogleMapsUrl: row.placeGoogleMapsUrl,
        votesCount: voters.length,
        hasVoted: voters.some((v) => v.userId === currentUser.id),
        voters,
      },
    });
    optionsByPoll.set(row.option.pollId, list);
  }

  const polls: GroupPollSummary[] = pollRows.map((row) => {
    const opts = (optionsByPoll.get(row.poll.id) || [])
      .sort((a, b) => a.position - b.position)
      .map((item) => item.detail);
    const totalVotes = opts.reduce((acc, o) => acc + o.votesCount, 0);
    const fallbackGroup = groupInfoMap.get(row.poll.groupId);
    const canManage =
      currentUser.role === "admin" ||
      row.poll.createdById === currentUser.id ||
      adminGroupIds.has(row.poll.groupId);

    return {
      id: row.poll.id,
      groupId: row.poll.groupId,
      groupName: row.groupName || fallbackGroup?.name || null,
      groupIcon: row.groupIcon || fallbackGroup?.icon || "🍻",
      title: row.poll.title,
      allowMultiple: row.poll.allowMultiple,
      status: row.poll.status === "closed" ? "closed" : "open",
      createdById: row.poll.createdById,
      createdByName: row.creatorName,
      createdAt: row.poll.createdAt.toISOString(),
      closedAt: row.poll.closedAt ? row.poll.closedAt.toISOString() : null,
      totalVotes,
      uniqueVotersCount: votersByPoll.get(row.poll.id)?.size || 0,
      canManage,
      options: opts,
    };
  });

  return { polls, activeGroupId, activeGroupName };
}

export async function createGroupPollAction(input: {
  title: string;
  placeIds: string[];
  allowMultiple?: boolean;
  groupId?: string | null;
}): Promise<{ pollId?: string; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para crear una votación." };
  }

  const cleanTitle = input.title.trim().slice(0, 140);
  if (cleanTitle.length < 2) {
    return { error: "Escribe un título corto para la votación." };
  }

  const uniquePlaceIds = Array.from(new Set((input.placeIds || []).filter(Boolean)));
  if (uniquePlaceIds.length < 2) {
    return { error: "Selecciona al menos 2 locales para votar." };
  }
  if (uniquePlaceIds.length > 8) {
    return { error: "Puedes incluir hasta 8 locales como máximo en una votación." };
  }

  const placeRows = await db
    .select({ id: places.id, groupId: places.groupId, name: places.name })
    .from(places)
    .where(and(inArray(places.id, uniquePlaceIds), isNull(places.deletedAt)));

  if (placeRows.length < 2) {
    return { error: "Al menos 2 locales seleccionados deben existir." };
  }

  const workspace = await getActiveWorkspace();
  let targetGroupId = input.groupId || null;

  if (!targetGroupId && workspace?.mode === "group" && workspace.groupId) {
    targetGroupId = workspace.groupId;
  }
  if (!targetGroupId) {
    const distinctGroups = Array.from(
      new Set(placeRows.map((p) => p.groupId).filter((id): id is string => Boolean(id)))
    );
    if (distinctGroups.length === 1) {
      targetGroupId = distinctGroups[0];
    }
  }

  if (!targetGroupId) {
    return {
      error: "Las votaciones solo pueden crearse con locales de un mismo grupo compartido.",
    };
  }

  const membership = await getGroupMembership(currentUser.id, targetGroupId);
  if (!membership.isMember && currentUser.role !== "admin") {
    return { error: "No perteneces a este grupo." };
  }

  const placeMap = new Map(placeRows.map((p) => [p.id, p]));
  const orderedValidIds = uniquePlaceIds.filter((id) => {
    const row = placeMap.get(id);
    return row && row.groupId === targetGroupId;
  });

  if (orderedValidIds.length < 2) {
    return {
      error: "Todos los locales de la votación deben pertenecer al mismo grupo.",
    };
  }

  const [created] = await db
    .insert(groupPolls)
    .values({
      groupId: targetGroupId,
      createdById: currentUser.id,
      title: cleanTitle,
      allowMultiple: input.allowMultiple ?? true,
      status: "open",
    })
    .returning();

  await db.insert(groupPollOptions).values(
    orderedValidIds.map((placeId, idx) => ({
      pollId: created.id,
      placeId,
      position: idx,
    }))
  );

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "poll",
    entityId: created.id,
    action: "poll_created",
    metadata: {
      groupId: targetGroupId,
      title: cleanTitle,
      optionsCount: orderedValidIds.length,
    },
  });

  const [groupInfo] = await db
    .select({ name: sharingGroups.name })
    .from(sharingGroups)
    .where(eq(sharingGroups.id, targetGroupId))
    .limit(1);

  void sendPushNotificationToGroup({
    groupId: targetGroupId,
    excludeUserId: currentUser.id,
    eventType: "new_poll",
    title: groupInfo?.name ? `🗳️ ${groupInfo.name}` : "🗳️ Nueva votación en GastroMap",
    body: `${currentUser.name}: ${cleanTitle}`,
    url: `/?focusPoll=${encodeURIComponent(created.id)}`,
    tag: `poll-${created.id}`,
  });

  revalidatePath("/");
  return { pollId: created.id };
}

export async function togglePollVoteAction(
  pollId: string,
  optionId: string
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "Debes iniciar sesión para votar." };
  }

  const [poll] = await db
    .select()
    .from(groupPolls)
    .where(eq(groupPolls.id, pollId))
    .limit(1);

  if (!poll) {
    return { error: "Votación no encontrada." };
  }
  if (poll.status !== "open") {
    return { error: "Esta votación ya está cerrada." };
  }

  const membership = await getGroupMembership(currentUser.id, poll.groupId);
  if (!membership.isMember && currentUser.role !== "admin") {
    return { error: "No perteneces al grupo de esta votación." };
  }

  const [option] = await db
    .select()
    .from(groupPollOptions)
    .where(and(eq(groupPollOptions.id, optionId), eq(groupPollOptions.pollId, pollId)))
    .limit(1);

  if (!option) {
    return { error: "Opción de votación no válida." };
  }

  const [existingVote] = await db
    .select()
    .from(groupPollVotes)
    .where(
      and(eq(groupPollVotes.optionId, optionId), eq(groupPollVotes.userId, currentUser.id))
    )
    .limit(1);

  if (existingVote) {
    await db.delete(groupPollVotes).where(eq(groupPollVotes.id, existingVote.id));
  } else {
    if (!poll.allowMultiple) {
      await db
        .delete(groupPollVotes)
        .where(and(eq(groupPollVotes.pollId, pollId), eq(groupPollVotes.userId, currentUser.id)));
    }
    await db
      .insert(groupPollVotes)
      .values({
        pollId,
        optionId,
        userId: currentUser.id,
      })
      .onConflictDoNothing();
  }

  revalidatePath("/");
  return { success: true };
}

export async function closeGroupPollAction(
  pollId: string,
  reopen = false
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "No autenticado." };
  }

  const [poll] = await db
    .select()
    .from(groupPolls)
    .where(eq(groupPolls.id, pollId))
    .limit(1);

  if (!poll) {
    return { error: "Votación no encontrada." };
  }

  const membership = await getGroupMembership(currentUser.id, poll.groupId);
  const canManage =
    currentUser.role === "admin" ||
    poll.createdById === currentUser.id ||
    membership.isGroupAdmin;

  if (!canManage) {
    return { error: "No tienes permisos para modificar esta votación." };
  }

  const nextStatus = reopen ? "open" : "closed";
  await db
    .update(groupPolls)
    .set({
      status: nextStatus,
      closedAt: reopen ? null : new Date(),
    })
    .where(eq(groupPolls.id, pollId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "poll",
    entityId: pollId,
    action: reopen ? "poll_reopened" : "poll_closed",
    metadata: { groupId: poll.groupId, title: poll.title },
  });

  revalidatePath("/");
  return { success: true };
}

export async function deleteGroupPollAction(
  pollId: string
): Promise<{ success?: boolean; error?: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { error: "No autenticado." };
  }

  const [poll] = await db
    .select()
    .from(groupPolls)
    .where(eq(groupPolls.id, pollId))
    .limit(1);

  if (!poll) {
    return { error: "Votación no encontrada." };
  }

  const membership = await getGroupMembership(currentUser.id, poll.groupId);
  const canManage =
    currentUser.role === "admin" ||
    poll.createdById === currentUser.id ||
    membership.isGroupAdmin;

  if (!canManage) {
    return { error: "No tienes permisos para eliminar esta votación." };
  }

  await db.delete(groupPolls).where(eq(groupPolls.id, pollId));

  await logAudit({
    actorUserId: currentUser.id,
    entityType: "poll",
    entityId: pollId,
    action: "poll_deleted",
    metadata: { groupId: poll.groupId, title: poll.title },
  });

  revalidatePath("/");
  return { success: true };
}
