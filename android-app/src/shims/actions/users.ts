import type { AssignableAuthorOption, SafeUser } from "../../../../src/lib/actions/users";
import { saveLocalProfile } from "../../local/localProfile";
export type { AssignableAuthorOption, SafeUser };
const SERVER_ONLY = { error: "Disponible en Modo Servidor" };
export async function getAssignableAuthorsAction(): Promise<AssignableAuthorOption[]> { return []; }
export async function getAllUsersAction(): Promise<SafeUser[]> { return []; }
export async function updateMyProfileAction(
  input: FormData | { name?: string; username?: string; email?: string }
) {
  const profile =
    typeof FormData !== "undefined" && input instanceof FormData
      ? saveLocalProfile({
          name: String(input.get("name") || ""),
          username: String(input.get("username") || ""),
          email: String(input.get("email") || ""),
        })
      : saveLocalProfile({
          name: (input as { name?: string })?.name,
          username: (input as { username?: string })?.username,
          email: (input as { email?: string })?.email,
        });
  return { success: true, profile };
}
export async function createUserDirectlyAction() { return SERVER_ONLY; }
export async function updateUserByAdminAction() { return SERVER_ONLY; }
export async function updateUserRoleAction() { return SERVER_ONLY; }
export async function toggleUserStatusAction() { return SERVER_ONLY; }
export async function resetUserPasswordAction() { return SERVER_ONLY; }
export async function deleteUserAction() { return SERVER_ONLY; }
export async function deleteMultipleUsersAction() { return SERVER_ONLY; }
export async function getUserDeletionImpactAction() { return null; }
