import type { AuditLogRow } from "../../../../../src/lib/actions/audit";
export type { AuditLogRow };
export async function getAuditLogsAction(): Promise<AuditLogRow[]> { return []; }
export async function purgeAuditLogsAction() { return { success: true }; }
