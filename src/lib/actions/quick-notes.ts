"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { quickPlaceNotes, sharingGroupMembers } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getActiveWorkspace } from "@/lib/workspace";

export interface QuickPlaceNoteItem {
  id: string;
  text: string;
  groupId: string | null;
  createdAt: string;
  updatedAt: string;
}

const MAX_NOTE_LENGTH = 500;

async function isMemberOfGroup(userId: string, groupId: string): Promise<boolean> {
  const [member] = await db
    .select({ id: sharingGroupMembers.id })
    .from(sharingGroupMembers)
    .where(and(eq(sharingGroupMembers.groupId, groupId), eq(sharingGroupMembers.userId, userId)))
    .limit(1);
  return Boolean(member);
}

export async function getQuickNotesAction(
  groupId?: string | null
): Promise<{ notes: QuickPlaceNoteItem[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { notes: [], error: "No autenticado." };

  const targetGroupId =
    groupId !== undefined
      ? groupId || null
      : (await getActiveWorkspace())?.mode === "group"
        ? (await getActiveWorkspace())?.groupId || null
        : null;
  if (targetGroupId) {
    const allowed = user.role === "admin" || (await isMemberOfGroup(user.id, targetGroupId));
    if (!allowed) return { notes: [], error: "Sin acceso a este grupo." };
  }

  try {
    const rows = await db
      .select({
        id: quickPlaceNotes.id,
        text: quickPlaceNotes.text,
        groupId: quickPlaceNotes.groupId,
        createdAt: quickPlaceNotes.createdAt,
        updatedAt: quickPlaceNotes.updatedAt,
      })
      .from(quickPlaceNotes)
      .where(
        targetGroupId
          ? eq(quickPlaceNotes.groupId, targetGroupId)
          : and(eq(quickPlaceNotes.userId, user.id), isNull(quickPlaceNotes.groupId))
      )
      .orderBy(desc(quickPlaceNotes.createdAt))
      .limit(100);

    return {
      notes: rows.map((r) => ({
        id: r.id,
        text: r.text,
        groupId: r.groupId,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    };
  } catch {
    return { notes: [], error: "No se pudieron cargar los apuntes." };
  }
}

export async function createQuickNoteAction(
  text: string,
  groupId?: string | null
): Promise<{ success?: boolean; note?: QuickPlaceNoteItem; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "No autenticado." };

  const clean = text.trim().slice(0, MAX_NOTE_LENGTH);
  if (!clean) return { error: "Escribe algo para guardar el apunte." };

  const targetGroupId =
    groupId !== undefined
      ? groupId || null
      : (await getActiveWorkspace())?.mode === "group"
        ? (await getActiveWorkspace())?.groupId || null
        : null;
  if (targetGroupId) {
    const allowed = user.role === "admin" || (await isMemberOfGroup(user.id, targetGroupId));
    if (!allowed) return { error: "Sin acceso a este grupo." };
  }

  try {
    const [inserted] = await db
      .insert(quickPlaceNotes)
      .values({
        userId: user.id,
        groupId: targetGroupId,
        text: clean,
      })
      .returning();

    return {
      success: true,
      note: {
        id: inserted.id,
        text: inserted.text,
        groupId: inserted.groupId,
        createdAt: inserted.createdAt.toISOString(),
        updatedAt: inserted.updatedAt.toISOString(),
      },
    };
  } catch {
    return { error: "No se pudo guardar el apunte." };
  }
}

export async function createQuickNotesBatchAction(
  texts: string[],
  groupId?: string | null
): Promise<{ success?: boolean; notes?: QuickPlaceNoteItem[]; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "No autenticado." };

  const cleanLines = texts
    .map((t) => String(t || "").trim().slice(0, MAX_NOTE_LENGTH))
    .filter(Boolean)
    .slice(0, 50);
  if (cleanLines.length === 0) return { error: "Escribe algo para guardar el apunte." };

  const ws = groupId === undefined ? await getActiveWorkspace() : null;
  const targetGroupId =
    groupId !== undefined
      ? groupId || null
      : ws?.mode === "group"
        ? ws.groupId || null
        : null;
  if (targetGroupId) {
    const allowed = user.role === "admin" || (await isMemberOfGroup(user.id, targetGroupId));
    if (!allowed) return { error: "Sin acceso a este grupo." };
  }

  try {
    const inserted = await db
      .insert(quickPlaceNotes)
      .values(
        cleanLines.map((clean) => ({
          userId: user.id,
          groupId: targetGroupId,
          text: clean,
        }))
      )
      .returning();

    return {
      success: true,
      notes: inserted.map((row) => ({
        id: row.id,
        text: row.text,
        groupId: row.groupId,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
    };
  } catch {
    return { error: "No se pudieron guardar los apuntes." };
  }
}

export async function updateQuickNoteAction(
  id: string,
  text: string
): Promise<{ success?: boolean; note?: QuickPlaceNoteItem; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "No autenticado." };

  const clean = text.trim().slice(0, MAX_NOTE_LENGTH);
  if (!clean) return { error: "El apunte no puede estar vacío." };

  try {
    const [existing] = await db
      .select()
      .from(quickPlaceNotes)
      .where(eq(quickPlaceNotes.id, id))
      .limit(1);
    if (!existing) return { error: "Apunte no encontrado." };

    const isMember = existing.groupId
      ? await isMemberOfGroup(user.id, existing.groupId)
      : false;
    const allowed =
      user.role === "admin" ||
      (existing.groupId ? isMember : existing.userId === user.id);
    if (!allowed) return { error: "Sin permisos para editar este apunte." };

    const [updated] = await db
      .update(quickPlaceNotes)
      .set({ text: clean, updatedAt: new Date() })
      .where(eq(quickPlaceNotes.id, id))
      .returning();

    return {
      success: true,
      note: {
        id: updated.id,
        text: updated.text,
        groupId: updated.groupId,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    };
  } catch {
    return { error: "No se pudo actualizar el apunte." };
  }
}

export async function deleteQuickNoteAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "No autenticado." };

  try {
    const [existing] = await db
      .select()
      .from(quickPlaceNotes)
      .where(eq(quickPlaceNotes.id, id))
      .limit(1);
    if (!existing) return { success: true };

    const isMember = existing.groupId
      ? await isMemberOfGroup(user.id, existing.groupId)
      : false;
    const allowed =
      user.role === "admin" ||
      (existing.groupId ? isMember : existing.userId === user.id);
    if (!allowed) return { error: "Sin permisos para eliminar este apunte." };

    await db.delete(quickPlaceNotes).where(eq(quickPlaceNotes.id, id));
    return { success: true };
  } catch {
    return { error: "No se pudo eliminar el apunte." };
  }
}
