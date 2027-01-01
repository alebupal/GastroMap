import type { QuickPlaceNoteItem } from "../../../../src/lib/actions/quick-notes";
import {
  getLocalQuickNotes,
  newLocalId,
  saveLocalQuickNotes,
} from "../../local/localStore";

export type { QuickPlaceNoteItem };

const MAX_NOTE_LENGTH = 500;

export async function getQuickNotesAction(): Promise<{
  notes: QuickPlaceNoteItem[];
  error?: string;
}> {
  return { notes: getLocalQuickNotes() };
}

export async function createQuickNoteAction(
  text: string
): Promise<{ success?: boolean; note?: QuickPlaceNoteItem; error?: string }> {
  const clean = text.trim().slice(0, MAX_NOTE_LENGTH);
  if (!clean) return { error: "Escribe algo para guardar el apunte." };

  const now = new Date().toISOString();
  const note: QuickPlaceNoteItem = {
    id: newLocalId(),
    text: clean,
    groupId: null,
    createdAt: now,
    updatedAt: now,
  };
  saveLocalQuickNotes([note, ...getLocalQuickNotes()]);
  return { success: true, note };
}

export async function createQuickNotesBatchAction(
  texts: string[]
): Promise<{ success?: boolean; notes?: QuickPlaceNoteItem[]; error?: string }> {
  const cleanLines = texts
    .map((t) => String(t || "").trim().slice(0, MAX_NOTE_LENGTH))
    .filter(Boolean)
    .slice(0, 50);
  if (cleanLines.length === 0) return { error: "Escribe algo para guardar el apunte." };

  const now = new Date().toISOString();
  const created: QuickPlaceNoteItem[] = cleanLines.map((clean) => ({
    id: newLocalId(),
    text: clean,
    groupId: null,
    createdAt: now,
    updatedAt: now,
  }));
  saveLocalQuickNotes([...created.slice().reverse(), ...getLocalQuickNotes()]);
  return { success: true, notes: created };
}

export async function updateQuickNoteAction(
  id: string,
  text: string
): Promise<{ success?: boolean; note?: QuickPlaceNoteItem; error?: string }> {
  const clean = text.trim().slice(0, MAX_NOTE_LENGTH);
  if (!clean) return { error: "El apunte no puede estar vacío." };

  const current = getLocalQuickNotes();
  let updatedNote: QuickPlaceNoteItem | undefined;
  const next = current.map((n) => {
    if (n.id !== id) return n;
    updatedNote = { ...n, text: clean, updatedAt: new Date().toISOString() };
    return updatedNote;
  });
  if (!updatedNote) return { error: "Apunte no encontrado." };
  saveLocalQuickNotes(next);
  return { success: true, note: updatedNote };
}

export async function deleteQuickNoteAction(
  id: string
): Promise<{ success?: boolean; error?: string }> {
  saveLocalQuickNotes(getLocalQuickNotes().filter((n) => n.id !== id));
  return { success: true };
}
