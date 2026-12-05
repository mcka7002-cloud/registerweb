/**
 * D11 follow-up list (MVP3b #98): row shape of `follow_up_list` and display helpers. The rules (who is listed, why,
 * since when, who sees whom) live only in SQL; these helpers only sort rows into the page's tabs and format text.
 */

export const FOLLOW_UP_REASONS = ["absent", "not_renewed"] as const;
export type FollowUpReason = (typeof FOLLOW_UP_REASONS)[number];

export const FOLLOW_UP_RESULTS = ["talked", "no_answer", "quit"] as const;
export type FollowUpResult = (typeof FOLLOW_UP_RESULTS)[number];

export const FOLLOW_UP_TABS = ["all", ...FOLLOW_UP_REASONS] as const;
export type FollowUpTab = (typeof FOLLOW_UP_TABS)[number];

export interface LastCall {
  result: FollowUpResult;
  note: string | null;
  at: string;
  byName: string | null;
  /** Calls since the child went on the list. */
  count: number;
}

export interface FollowUpRow {
  studentId: string;
  name: string;
  nickname: string | null;
  branchId: string;
  branchName: string;
  reason: FollowUpReason;
  since: string;
  days: number;
  lastAttended: string | null;
  contactName: string | null;
  contactRelation: string | null;
  phone: string | null;
  lastCall: LastCall | null;
}

/** `?tab=` of /staff/follow-up; anything else is "all". */
export function followUpTab(raw: string | undefined): FollowUpTab {
  return (FOLLOW_UP_TABS as readonly string[]).includes(raw ?? "") ? (raw as FollowUpTab) : "all";
}

/** Counts for the tabs ทั้งหมด / ไม่มาเรียน / แพ็กหมดไม่ต่อ. */
export function countByTab(rows: Pick<FollowUpRow, "reason">[]): Record<FollowUpTab, number> {
  return {
    all: rows.length,
    absent: rows.filter((r) => r.reason === "absent").length,
    not_renewed: rows.filter((r) => r.reason === "not_renewed").length,
  };
}

/** The rows of one tab, in the order the database gave them (longest first). */
export function rowsForTab<T extends Pick<FollowUpRow, "reason">>(rows: T[], tab: FollowUpTab): T[] {
  return tab === "all" ? rows : rows.filter((r) => r.reason === tab);
}

/** "0892223344" → "089-222-3344", "021234567" → "02-123-4567"; anything else as stored. */
export function phoneText(phone: string): string {
  if (/^\d{10}$/.test(phone)) return phone.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");
  if (/^\d{9}$/.test(phone)) return phone.replace(/^(\d{2})(\d{3})(\d{4})$/, "$1-$2-$3");
  return phone;
}

type RpcRow = {
  student_id: string;
  name: string;
  nickname: string | null;
  branch_id: string;
  branch_name: string;
  reason: string;
  since: string;
  days: number;
  last_attended: string | null;
  contact_name: string | null;
  contact_relation: string | null;
  phone: string | null;
  last_call: unknown;
};

function toLastCall(raw: unknown): LastCall | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as { result?: string; note?: string | null; at?: string; by_name?: string | null; count?: number };
  if (!c.at || !(FOLLOW_UP_RESULTS as readonly string[]).includes(c.result ?? "")) return null;
  return {
    result: c.result as FollowUpResult,
    note: c.note?.trim() ? c.note.trim() : null,
    at: c.at,
    byName: c.by_name ?? null,
    count: Number(c.count ?? 1),
  };
}

/** One `follow_up_list` row as the page uses it; rows with a reason the page does not know are dropped. */
export function toFollowUpRow(r: RpcRow): FollowUpRow | null {
  if (!(FOLLOW_UP_REASONS as readonly string[]).includes(r.reason)) return null;
  return {
    studentId: r.student_id,
    name: r.name,
    nickname: r.nickname?.trim() ? r.nickname.trim() : null,
    branchId: r.branch_id,
    branchName: r.branch_name,
    reason: r.reason as FollowUpReason,
    since: r.since,
    days: r.days,
    lastAttended: r.last_attended,
    contactName: r.contact_name,
    contactRelation: r.contact_relation?.trim() ? r.contact_relation.trim() : null,
    phone: r.phone?.trim() ? r.phone.trim() : null,
    lastCall: toLastCall(r.last_call),
  };
}
