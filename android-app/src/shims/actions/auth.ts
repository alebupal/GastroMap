import type { SafeInvitation } from "../../../../../src/lib/actions/auth";
export type { SafeInvitation };
const SERVER_ONLY = { error: "Disponible en Modo Servidor" };
export async function loginAction() { return SERVER_ONLY; }
export async function logoutAction() { return { success: true }; }
export async function registerPublicAction() { return SERVER_ONLY; }
export async function registerWithInvitationAction() { return SERVER_ONLY; }
export async function setupAdminAction() { return SERVER_ONLY; }
export async function impersonateUserAction() { return SERVER_ONLY; }
export async function stopImpersonationAction() { return { success: true }; }
export async function getAllInvitationsAction(): Promise<SafeInvitation[]> { return []; }
export async function createInvitationAction() { return SERVER_ONLY; }
export async function deleteInvitationAction() { return SERVER_ONLY; }
export async function updateUserLocaleAction(locale: string) {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("gastromap_locale", locale);
    }
  } catch {
    /* Ignorar */
  }
  return { success: true };
}
