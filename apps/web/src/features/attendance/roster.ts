import { careFor, type Care, type CareSource } from "./care";

type Embed<T> = T | T[] | null;
const one = <T>(v: Embed<T> | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export interface RosterAttendance {
  id: string;
  method: "scan" | "manual";
  reason: string | null;
  is_trial: boolean;
  recorded_at: string;
  recordedBy: string | null;
  voided_at: string | null;
  void_reason: string | null;
  voidedBy: string | null;
}

export interface RosterStudent {
  id: string;
  code: string;
  name: string;
  nickname: string | null;
  beltRankId: number;
  belt: string | null;
  /** Health note and whom to call; null without a note or without the parent's consent. */
  care: Care | null;
}

type BookingStatus = "booked" | "attended" | "absent" | "cancelled";

export interface RosterRow {
  key: string;
  /** null = moved to another branch: the old branch may read the booking and the check-in, not the student (#97). */
  student: RosterStudent | null;
  bookingStatus: BookingStatus | null;
  attendances: RosterAttendance[];
}

export type StudentEmbed = CareSource & {
  id: string;
  code: string;
  first_name: string;
  last_name: string;
  nickname: string | null;
  belt_rank_id: number;
  belt_ranks: Embed<{ name_th: string }>;
};

export interface BookingSource {
  student_id: string;
  status: BookingStatus;
  students: Embed<StudentEmbed>;
}

export interface AttendanceSource extends Omit<RosterAttendance, "recordedBy" | "voidedBy"> {
  student_id: string;
  recorder: Embed<{ full_name: string }>;
  voider: Embed<{ full_name: string }>;
  students: Embed<StudentEmbed>;
}

function toStudent(embed: Embed<StudentEmbed>): RosterStudent | null {
  const s = one(embed);
  if (!s) return null;
  return {
    id: s.id,
    code: s.code,
    name: `${s.first_name} ${s.last_name}`,
    nickname: s.nickname,
    beltRankId: s.belt_rank_id,
    belt: one(s.belt_ranks)?.name_th ?? null,
    care: careFor(s),
  };
}

/**
 * One row per student from the bookings (not cancelled) and check-ins of a class, with the counts. Rows without a readable
 * student stay, so the numbers are the ones `listSessions` shows; they come last, because there is no name to sort by.
 */
export function rosterRows(bookings: BookingSource[], attendances: AttendanceSource[]) {
  const byStudent = new Map<string, RosterRow>();
  for (const b of bookings) {
    byStudent.set(b.student_id, { key: b.student_id, student: toStudent(b.students), bookingStatus: b.status, attendances: [] });
  }
  for (const a of attendances) {
    let row = byStudent.get(a.student_id);
    if (!row) {
      row = { key: a.student_id, student: toStudent(a.students), bookingStatus: null, attendances: [] };
      byStudent.set(a.student_id, row);
    }
    row.attendances.push({
      id: a.id,
      method: a.method,
      reason: a.reason,
      is_trial: a.is_trial,
      recorded_at: a.recorded_at,
      recordedBy: one(a.recorder)?.full_name ?? null,
      voided_at: a.voided_at,
      void_reason: a.void_reason,
      voidedBy: one(a.voider)?.full_name ?? null,
    });
  }

  const label = (s: RosterStudent) => s.nickname ?? s.name;
  const rows = [...byStudent.values()].sort((x, y) =>
    x.student && y.student ? label(x.student).localeCompare(label(y.student), "th") : Number(!x.student) - Number(!y.student),
  );
  return {
    rows,
    booked: rows.filter((r) => r.bookingStatus === "booked" || r.bookingStatus === "attended").length,
    checkedIn: rows.filter((r) => r.attendances.some((a) => !a.voided_at)).length,
  };
}
