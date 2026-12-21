import type {
  AdminGroupOverviewItem,
  GroupInviteItem,
  GroupJoinRequestItem,
  SharingGroupWithMembers,
} from "../../../../../src/lib/actions/groups";
export type {
  AdminGroupOverviewItem,
  GroupInviteItem,
  GroupJoinRequestItem,
  SharingGroupWithMembers,
};
const SERVER_ONLY = { error: "Disponible en Modo Servidor" };
export async function getMyGroupsAction(): Promise<SharingGroupWithMembers[]> { return []; }
export async function getAllGroupsAdminAction(): Promise<AdminGroupOverviewItem[]> { return []; }
export async function getGroupInvitesAction(): Promise<GroupInviteItem[]> { return []; }
export async function getGroupJoinRequestsAction(): Promise<GroupJoinRequestItem[]> { return []; }
export async function getGroupApiUsageAction() { return { used: 0, limit: 0 }; }
export async function createGroupAction() { return SERVER_ONLY; }
export async function renameGroupAction() { return SERVER_ONLY; }
export async function deleteGroupAction() { return SERVER_ONLY; }
export async function switchActiveSpaceAction() { return { success: true }; }
export async function addGroupMemberAction() { return SERVER_ONLY; }
export async function removeGroupMemberAction() { return SERVER_ONLY; }
export async function setGroupMemberRoleAction() { return SERVER_ONLY; }
export async function createGroupInviteAction() { return SERVER_ONLY; }
export async function revokeGroupInviteAction() { return SERVER_ONLY; }
export async function decideGroupJoinRequestAction() { return SERVER_ONLY; }
export async function transferGroupOwnershipAndLeaveAction() { return SERVER_ONLY; }
export async function updateGroupApiSettingsAction() { return SERVER_ONLY; }
export async function updateGroupSettingsAction() { return SERVER_ONLY; }
