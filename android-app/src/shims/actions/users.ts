import type { AssignableAuthorOption, SafeUser } from "../../../../../src/lib/actions/users";
export type { AssignableAuthorOption, SafeUser };
const SERVER_ONLY = { error: "Disponible en Modo Servidor" };
export async function getAssignableAuthorsAction(): Promise<AssignableAuthorOption[]> { return []; }
export async function getAllUsersAction(): Promise<SafeUser[]> { return []; }
export async function updateMyProfileAction() { return SERVER_ONLY; }
export async function createUserDirectlyAction() { return SERVER_ONLY; }
export async function updateUserByAdminAction() { return SERVER_ONLY; }
export async function updateUserRoleAction() { return SERVER_ONLY; }
export async function toggleUserStatusAction() { return SERVER_ONLY; }
export async function resetUserPasswordAction() { return SERVER_ONLY; }
export async function deleteUserAction() { return SERVER_ONLY; }
export async function deleteMultipleUsersAction() { return SERVER_ONLY; }
export async function getUserDeletionImpactAction() { return null; }
