import type { ClassType } from "@registerweb/domain";

/** The fields of an injury record that can be edited (`p_fields` of `record_injury` / `edit_injury`, `before` of an edit). */
export interface InjuryFields {
  occurred_at: string;
  what_happened: string;
  care_given: string;
  helpers: string | null;
  parent_informed_at: string | null;
}

export interface InjuryEdit {
  edited_at: string;
  edited_by_name: string | null;
  before: InjuryFields;
}

/** One row of `student_injuries`. Staff also get `created_by`, `can_edit` and `edits`; parents do not. */
export interface InjuryRecord extends InjuryFields {
  id: string;
  branch_name: string;
  class_date: string | null;
  class_starts_at: string | null;
  class_ends_at: string | null;
  class_type: ClassType | null;
  created_at: string;
  created_by_name: string | null;
  updated_at: string | null;
  updated_by_name: string | null;
  edit_count: number;
  created_by?: string;
  can_edit?: boolean;
  edits?: InjuryEdit[];
}

/** Lengths the form allows (the database checks them too: 1–1,000 and 0–200 characters). */
export const INJURY_TEXT_MAX = 1000;
export const INJURY_HELPERS_MAX = 200;

/** "2026-12-16" + "17:25" → "2026-12-16T17:25:00+07:00" (Bangkok); "" when either is empty. */
export function bkkTimestamp(date: string, time: string): string {
  if (!date || !time) return "";
  return `${date}T${time}:00+07:00`;
}

/** A timestamp as its Bangkok date (YYYY-MM-DD) and clock time (HH:MM). */
export function bkkParts(at: string | Date): { date: string; time: string } {
  const d = typeof at === "string" ? new Date(at) : at;
  return {
    date: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d),
    time: new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Bangkok" }).format(d),
  };
}

/** What the injury form holds: dates are YYYY-MM-DD, times HH:MM or "" (Bangkok). */
export interface InjuryInput {
  occurredDate: string;
  occurredTime: string;
  whatHappened: string;
  careGiven: string;
  helpers: string;
  informedDate: string;
  informedTime: string;
}

export type InjuryField = "student" | "occurred" | "what_happened" | "care_given" | "helpers" | "informed";
export type InjuryProblem = "required" | "tooLong" | "bad" | "before" | "future";

const chars = (s: string) => [...s.trim()].length;

/**
 * Where the injury form shows a refusal of `record_injury` / `edit_injury`. The database decides; this only picks the field
 * the message goes next to. An empty result means the code has no field (the form shows the common text instead).
 */
export function injuryFieldErrors(
  code: string,
  v: InjuryInput,
  now: Date = new Date(),
): Partial<Record<InjuryField, InjuryProblem>> {
  const out: Partial<Record<InjuryField, InjuryProblem>> = {};
  if (code === "FIELDS_REQUIRED") {
    if (!v.occurredTime) out.occurred = "required";
    if (!v.whatHappened.trim()) out.what_happened = "required";
    if (!v.careGiven.trim()) out.care_given = "required";
  } else if (code === "TOO_LONG") {
    if (chars(v.whatHappened) > INJURY_TEXT_MAX) out.what_happened = "tooLong";
    if (chars(v.careGiven) > INJURY_TEXT_MAX) out.care_given = "tooLong";
    if (chars(v.helpers) > INJURY_HELPERS_MAX) out.helpers = "tooLong";
  } else if (code === "BAD_TIME") {
    const occurred = Date.parse(bkkTimestamp(v.occurredDate, v.occurredTime));
    const informed = v.informedTime ? Date.parse(bkkTimestamp(v.informedDate, v.informedTime)) : null;
    if (occurred > now.getTime()) out.occurred = "bad";
    else if (informed !== null && informed < occurred) out.informed = "before";
    else if (informed !== null && informed > now.getTime()) out.informed = "future";
    else out.occurred = "bad";
  }
  return out;
}

export const EDIT_FIELDS = ["occurred_at", "what_happened", "care_given", "helpers", "parent_informed_at"] as const;
export type EditField = (typeof EDIT_FIELDS)[number];
const TIME_FIELDS = new Set<EditField>(["occurred_at", "parent_informed_at"]);

function same(field: EditField, a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return TIME_FIELDS.has(field) ? Date.parse(a) === Date.parse(b) : a === b;
}

export interface EditStep {
  edited_at: string;
  edited_by_name: string | null;
  changes: { field: EditField; before: string | null; after: string | null }[];
}

/**
 * "ดูประวัติการแก้": each edit with the fields it changed, newest first. `before` is what the edit kept; the value after it is
 * the next edit's `before`, or the record as it is now for the last edit.
 */
export function editSteps(current: InjuryFields, edits: readonly InjuryEdit[]): EditStep[] {
  const sorted = [...edits].sort((a, b) => Date.parse(a.edited_at) - Date.parse(b.edited_at));
  return sorted
    .map((e, n) => {
      const after = n + 1 < sorted.length ? sorted[n + 1].before : current;
      const changes = EDIT_FIELDS.filter((f) => !same(f, e.before[f] ?? null, after[f] ?? null)).map((f) => ({
        field: f,
        before: e.before[f] ?? null,
        after: after[f] ?? null,
      }));
      return { edited_at: e.edited_at, edited_by_name: e.edited_by_name, changes };
    })
    .reverse();
}

/** What `contactFor` needs from a student (staff or the parent may read these through RLS). */
export interface ContactSource {
  emergency_name: string | null;
  emergency_phone: string | null;
  guardians: { relation: string; phones: string[]; sort_order: number }[];
}

export type Contact =
  | { kind: "guardian"; relation: string; phone: string | null }
  | { kind: "emergency"; name: string | null; phone: string | null };

/** Whom the teacher calls about an injury: the first guardian's main number, or the emergency contact of an adult. */
export function contactFor(s: ContactSource): Contact | null {
  const g = [...s.guardians].sort((a, b) => a.sort_order - b.sort_order)[0];
  if (g) return { kind: "guardian", relation: g.relation.trim(), phone: g.phones[0] ?? null };
  if (s.emergency_name || s.emergency_phone) return { kind: "emergency", name: s.emergency_name, phone: s.emergency_phone };
  return null;
}

/** The `injury` translator (texts `kin`, `titled`, `emergency`). */
export type Translate = (key: string, values?: Record<string, string | number>) => string;

/** "คุณแม่" for a family word in `kin` ("แม่"), the relation as typed otherwise, the contact's name, or "ผู้ติดต่อฉุกเฉิน". */
export function callee(t: Translate, c: Contact | null): string {
  if (c?.kind === "guardian" && c.relation) {
    return t("kin").split(/\s+/).includes(c.relation) ? t("titled", { relation: c.relation }) : c.relation;
  }
  if (c?.kind === "emergency" && c.name?.trim()) return c.name.trim();
  return t("emergency");
}
