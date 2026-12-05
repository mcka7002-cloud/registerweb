/**
 * Notices to parents (MVP3b #96, S-012): row shape of `list_notices` and date helpers for the D12b form.
 * Who may post or take down, the 200 characters and the 90 days are checked in SQL (`post_notice`,
 * `take_down_notice`); the form only uses them to set the counter and the date picker's range.
 */

export const NOTICE_MAX_LENGTH = 200;
/** The last day a new notice may show, counted from today (answer 145). The picker's `max`; SQL says BAD_DATE. */
export const NOTICE_MAX_DAYS = 90;

export const NOTICE_STATUSES = ["live", "ended", "down"] as const;
export type NoticeStatus = (typeof NOTICE_STATUSES)[number];

export interface StaffNotice {
  id: string;
  branchId: string | null;
  branchName: string | null;
  body: string;
  showUntil: string;
  createdAt: string;
  createdByName: string | null;
  takenDownAt: string | null;
  takenDownByName: string | null;
  status: NoticeStatus;
  canTakeDown: boolean;
}

type RpcRow = {
  id: string;
  branch_id: string | null;
  branch_name: string | null;
  body: string;
  show_until: string;
  created_at: string;
  created_by_name: string | null;
  taken_down_at: string | null;
  taken_down_by_name: string | null;
  status: string;
  can_take_down: boolean;
};

/** One `list_notices` row as D12 uses it; an unknown status reads as ended (shown, but not live). */
export function toStaffNotice(r: RpcRow): StaffNotice {
  return {
    id: r.id,
    branchId: r.branch_id,
    branchName: r.branch_name,
    body: r.body,
    showUntil: r.show_until,
    createdAt: r.created_at,
    createdByName: r.created_by_name,
    takenDownAt: r.taken_down_at,
    takenDownByName: r.taken_down_by_name,
    status: (NOTICE_STATUSES as readonly string[]).includes(r.status) ? (r.status as NoticeStatus) : "ended",
    canTakeDown: r.can_take_down === true,
  };
}

/** `YYYY-MM-DD` plus `days` calendar days. */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The date picker's range for a notice posted `today`: today .. today + 90. */
export function showUntilRange(today: string): { min: string; max: string } {
  return { min: today, max: addDays(today, NOTICE_MAX_DAYS) };
}

/** What `post_notice` will store and count: the text without spaces at either end. */
export function noticeLength(body: string): number {
  return [...body.trim()].length;
}

/** The form's branch value for "ทุกสาขา"; the action sends it as null. */
export const ALL_BRANCHES = "all";
