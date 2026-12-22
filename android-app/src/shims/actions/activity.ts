import type { GroupActivityItem, GroupActivityType } from "../../../../../src/lib/actions/activity";
export type { GroupActivityItem, GroupActivityType };
export async function getGroupActivityAction(): Promise<GroupActivityItem[]> { return []; }
export async function getGroupPulseBadgeAction() { return { latestActivityAt: null }; }
