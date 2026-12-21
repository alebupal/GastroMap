import type { GroupPollSummary } from "../../../../../src/lib/actions/polls";
export type { GroupPollSummary };
const SERVER_ONLY = { error: "Disponible en Modo Servidor" };
export async function getGroupPollsAction() { return { polls: [] as GroupPollSummary[] }; }
export async function createGroupPollAction() { return SERVER_ONLY; }
export async function togglePollVoteAction() { return SERVER_ONLY; }
export async function closeGroupPollAction() { return SERVER_ONLY; }
export async function deleteGroupPollAction() { return SERVER_ONLY; }
