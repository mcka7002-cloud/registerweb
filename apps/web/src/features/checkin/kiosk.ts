import type { RpcResult } from "@/lib/rpc";

/** What record_checkin returns (jsonb). `remaining` is null for unlimited packages. */
export interface CheckinResult {
  status: "ok" | "rejected" | "duplicate" | "queued";
  attendance_id?: string;
  problem?: string;
  student?: string | null;
  student_name?: string | null;
  remaining?: number | null;
}

/** Kiosk result screens (Figma page 09): K2 ok · K3 seeTeacher · K3b unreadable · K3c already · K3d offline. */
export type ResultKind = "ok" | "seeTeacher" | "unreadable" | "already" | "offline";

/**
 * `problem` texts that record_checkin returns with status "rejected"
 * (packages/db/supabase/migrations/20261113000001_mvp1_fixes.sql). They are the only reason codes it has.
 */
export const PROBLEM = {
  unknownCode: "ไม่พบรหัสนักเรียน",
  noSessionToday: "ไม่พบคลาสของวันนี้",
  alreadyCheckedIn: "เช็คชื่อคลาสนี้แล้ว",
  notBooked: "ไม่ได้จองคลาสนี้",
  otherBranch: "แพ็กเกจของสาขาอื่น",
  expired: "แพ็กเกจหมดอายุ",
  noSessionsLeft: "ครั้งคงเหลือ = 0",
} as const;

/**
 * Which result screen a check-in response shows. No rule is decided here: record_checkin decides, this only
 * picks the screen. Unknown codes and problems go to "ไปหาครู" so a teacher looks at them.
 */
export function resultKind(res: RpcResult<CheckinResult>): ResultKind {
  if (!res.ok) return res.code === "UNKNOWN" ? "offline" : "seeTeacher";
  switch (res.data.status) {
    case "ok":
      return "ok";
    case "duplicate":
      return "already";
    case "rejected":
      if (res.data.problem === PROBLEM.unknownCode) return "unreadable";
      if (res.data.problem === PROBLEM.alreadyCheckedIn) return "already";
      return "seeTeacher";
    default:
      return "seeTeacher";
  }
}

/** Why a child is sent to a teacher: message keys under `checkin.result.reasons`. */
export type SeeTeacherReason = "notBooked" | "otherBranch" | "expired" | "noSessionsLeft";

const REASON_OF: Record<string, SeeTeacherReason> = {
  [PROBLEM.notBooked]: "notBooked",
  [PROBLEM.otherBranch]: "otherBranch",
  [PROBLEM.expired]: "expired",
  [PROBLEM.noSessionsLeft]: "noSessionsLeft",
};

/**
 * The short reason under "ไปหาครูนะ" (sheet คำถาม Story ข้อ 94), until teachers have the failed-scan list (K4c, #78).
 * Null for a problem without a text for children: the screen then only says to see a teacher.
 */
export function seeTeacherReason(res: RpcResult<CheckinResult>): SeeTeacherReason | null {
  return (res.ok && res.data.problem && REASON_OF[res.data.problem]) || null;
}

/** The kiosk page is out of date (the class is not today's any more): reload it. */
export function needsReload(res: RpcResult<CheckinResult>): boolean {
  return res.ok && res.data.status === "rejected" && res.data.problem === PROBLEM.noSessionToday;
}

/** Name on a result screen: nickname first (big, read from a distance), else the full name. */
export function displayName(data: Pick<CheckinResult, "student" | "student_name"> | null | undefined): string | null {
  const nick = data?.student?.trim();
  if (nick) return nick;
  const full = data?.student_name?.trim();
  return full ? full : null;
}

export interface SessionTimes {
  id: string;
  startsAt: string;
  endsAt: string;
}

/**
 * "คลาสตอนนี้": the first class of the day that has not ended yet (so the next class once the previous one is
 * over), or the last class when all have ended. `sessions` are sorted by start; `now` is "HH:MM:SS" in Bangkok.
 */
export function pickCurrentSession<T extends SessionTimes>(sessions: readonly T[], now: string): T | null {
  if (sessions.length === 0) return null;
  return sessions.find((s) => s.endsAt > now) ?? sessions[sessions.length - 1];
}

const HHMM = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Bangkok" });
const HHMMSS = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "Asia/Bangkok",
});

/** "17:02" in Bangkok time. */
export function bangkokHhmm(at: Date | string): string {
  return HHMM.format(typeof at === "string" ? new Date(at) : at);
}

/** "17:02:09" in Bangkok time, comparable with class_sessions.starts_at / ends_at. */
export function bangkokTimeOfDay(now: Date = new Date()): string {
  return HHMMSS.format(now);
}

/** "17:00" from a Postgres time "17:00:00". */
export const hhmm = (time: string) => time.slice(0, 5);

/**
 * Typing on the on-screen keypad: digits only, so the "S" of a printed code (S00012) is added in front of the
 * first digit. A Bluetooth scanner or hardware keyboard types the whole code and is not changed.
 */
export const KEYPAD_PREFIX = "S";

export function keypadAppend(code: string, digit: string): string {
  if (code === "") return KEYPAD_PREFIX + digit;
  return code + digit;
}

export function keypadDelete(code: string): string {
  const next = code.slice(0, -1);
  return next === KEYPAD_PREFIX ? "" : next;
}

/**
 * Fills in the zeros of a code tapped on the keypad: S1 → S00001 (approve_registration pads to 5 digits).
 * Only for the keypad: a scanned "S12" can be an old card from the import and must stay as it is.
 */
export function keypadComplete(code: string): string {
  const digits = /^S(\d{1,4})$/.exec(code)?.[1];
  return digits ? KEYPAD_PREFIX + digits.padStart(5, "0") : code;
}
