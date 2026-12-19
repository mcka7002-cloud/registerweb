/**
 * Notices to parents (MVP3b #96, S-012): row shape of `list_notices` and date helpers for the D12b form.
 * Who may post, edit or take down, the 200 characters and the 90 days are checked in SQL (`post_notice`,
 * `edit_notice`, `take_down_notice`); the form only uses them to set the counter and the date picker's range.
 */

export const NOTICE_MAX_LENGTH = 200;
/** The last day a new notice may show, counted from today (answer 145). The picker's `max`; SQL says BAD_DATE. */
export const NOTICE_MAX_DAYS = 90;

export const NOTICE_STATUSES = ["live", "ended", "down"] as const;
export type NoticeStatus = (typeof NOTICE_STATUSES)[number];

/** One earlier version of a notice: what it said and until when, and who changed it (answer 145). */
export interface NoticeEdit {
  editedAt: string;
  editedByName: string | null;
  beforeBody: string;
  beforeShowUntil: string | null;
  /** It was marked important before this edit. */
  beforeImportant: boolean;
}

export interface StaffNotice {
  id: string;
  branchId: string | null;
  branchName: string | null;
  body: string;
  /** Shows on the parents' home page too; at most one live for any parent. */
  important: boolean;
  showUntil: string;
  createdAt: string;
  createdByName: string | null;
  takenDownAt: string | null;
  takenDownByName: string | null;
  status: NoticeStatus;
  canTakeDown: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
  editCount: number;
  canEdit: boolean;
  /** Earlier versions, newest edit first. */
  edits: NoticeEdit[];
}

type RpcRow = {
  id: string;
  branch_id: string | null;
  branch_name: string | null;
  body: string;
  important: boolean;
  show_until: string;
  created_at: string;
  created_by_name: string | null;
  taken_down_at: string | null;
  taken_down_by_name: string | null;
  status: string;
  can_take_down: boolean;
  updated_at: string | null;
  updated_by_name: string | null;
  edit_count: number;
  can_edit: boolean;
  edits: unknown;
};

const text = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** `list_notices.edits`: a JSON array, newest edit first. Anything that is not an edit with a text is left out. */
function toNoticeEdits(value: unknown): NoticeEdit[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((e): NoticeEdit[] => {
    if (typeof e !== "object" || e === null) return [];
    const r = e as Record<string, unknown>;
    const editedAt = text(r.edited_at);
    const beforeBody = text(r.before_body);
    if (!editedAt || beforeBody === null) return [];
    return [
      {
        editedAt,
        editedByName: text(r.edited_by_name),
        beforeBody,
        beforeShowUntil: text(r.before_show_until),
        beforeImportant: r.before_important === true,
      },
    ];
  });
}

/** One `list_notices` row as D12 uses it; an unknown status reads as ended (shown, but not live). */
export function toStaffNotice(r: RpcRow): StaffNotice {
  return {
    id: r.id,
    branchId: r.branch_id,
    branchName: r.branch_name,
    body: r.body,
    important: r.important === true,
    showUntil: r.show_until,
    createdAt: r.created_at,
    createdByName: r.created_by_name,
    takenDownAt: r.taken_down_at,
    takenDownByName: r.taken_down_by_name,
    status: (NOTICE_STATUSES as readonly string[]).includes(r.status) ? (r.status as NoticeStatus) : "ended",
    canTakeDown: r.can_take_down === true,
    updatedAt: r.updated_at ?? null,
    updatedByName: r.updated_by_name ?? null,
    editCount: r.edit_count ?? 0,
    canEdit: r.can_edit === true,
    edits: toNoticeEdits(r.edits),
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
