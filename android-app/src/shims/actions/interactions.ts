import type { CommentWithAuthor } from "../../../../src/lib/actions/interactions";
import { getLocalPlaces, saveLocalPlaces } from "../../local/localStore";

export type { CommentWithAuthor };

function mutatePlace(
  placeId: string,
  fn: (p: ReturnType<typeof getLocalPlaces>[number]) => ReturnType<typeof getLocalPlaces>[number]
) {
  const places = getLocalPlaces();
  const next = places.map((p) => (p.id === placeId ? fn(p) : p));
  saveLocalPlaces(next);
}

export async function setFavoriteAction(placeId: string, favorite: boolean) {
  mutatePlace(placeId, (p) => ({ ...p, isFavorite: favorite }));
  return { success: true };
}

export async function toggleFavoriteAction(placeId: string) {
  let nextVal = false;
  mutatePlace(placeId, (p) => {
    nextVal = !p.isFavorite;
    return { ...p, isFavorite: nextVal };
  });
  return { success: true, isFavorite: nextVal, favorite: nextVal };
}

export async function setPersonalStatusAction(
  placeId: string,
  status: "pending" | "visited" | null
) {
  mutatePlace(placeId, (p) => ({
    ...p,
    personalStatus: status,
    experienceStatus: status === "visited" ? "visited_by_me" : "untried",
  }));
  return { success: true };
}

export async function setPersonalRatingAction(placeId: string, rating: number | null) {
  mutatePlace(placeId, (p) => ({ ...p, rating }));
  return { success: true };
}

export async function savePrivateNotesAction(placeId: string, privateNotes: string) {
  mutatePlace(placeId, (p) => ({ ...p, privateNotes: privateNotes.trim() || null }));
  return { success: true };
}

export async function getPlaceCommentsAction(): Promise<CommentWithAuthor[]> {
  return [];
}
export async function addCommentAction() {
  return { error: "Los comentarios grupales requieren un servidor GastroMap." };
}
export async function deleteCommentAction() {
  return { success: true };
}
export async function updateCommentAction() {
  return { success: true };
}
