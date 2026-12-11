import type { Me } from "@/lib/auth";

/**
 * Whether to show "เช็คชื่อแทน" (display only; `staff_checkin` makes the real decision):
 * admin, or a teacher of the branch (any class of the branch since MVP3b.2, not only the ones they teach).
 */
export function showStaffCheckin(me: Me, session: { branch_id: string; teachers: { id: string }[] }): boolean {
  if (me.role === "admin") return true;
  return me.role === "teacher" && me.branchIds.includes(session.branch_id);
}

/** "17:00:00" → "17:00" */
export const hhmm = (time: string) => time.slice(0, 5);
