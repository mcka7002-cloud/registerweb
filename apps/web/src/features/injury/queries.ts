import { addDays } from "@registerweb/domain";
import { callRpc } from "@/lib/rpc";
import { createClient } from "@/lib/supabase/server";
import { bkkParts, contactFor, type Contact, type ContactSource, type InjuryRecord } from "./format";

/**
 * Injury records of one student through `student_injuries`, newest first (`recent` = the last 7 days, for the parent's
 * home card). Staff get the edit history; a parent gets the records without staff ids. Refused or failed = none.
 */
export async function listStudentInjuries(studentId: string, recent = false): Promise<InjuryRecord[]> {
  const res = await callRpc<InjuryRecord[] | null>("student_injuries", { p_student: studentId, p_recent: recent });
  return res.ok ? (res.data ?? []) : [];
}

const CONTACT_COLS = "id, emergency_name, emergency_phone, guardians(relation, phones, sort_order)";

/** Whom to call for each student (first guardian, or an adult's emergency contact); read through RLS. */
export async function getContacts(studentIds: string[]): Promise<Map<string, Contact | null>> {
  const out = new Map<string, Contact | null>();
  if (studentIds.length === 0) return out;
  const supabase = await createClient();
  const { data, error } = await supabase.from("students").select(CONTACT_COLS).in("id", studentIds);
  if (error) console.error("[getContacts]", error.code);
  for (const s of (data ?? []) as (ContactSource & { id: string })[]) out.set(s.id, contactFor(s));
  return out;
}

/** One student's nickname (or first name) and contact, for the parent's card and the record lines. */
export async function getStudentForInjury(studentId: string): Promise<{ name: string; contact: Contact | null } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .select(`nickname, first_name, ${CONTACT_COLS}`)
    .eq("id", studentId)
    .maybeSingle();
  if (error) console.error("[getStudentForInjury]", error.code);
  if (!data) return null;
  const s = data as unknown as ContactSource & { nickname: string | null; first_name: string };
  return { name: s.nickname ?? s.first_name, contact: contactFor(s) };
}

type SessionEmbed = { id: string; class_date: string; starts_at: string; cancelled: boolean };
const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/**
 * The class "เพิ่มบันทึก" opens on the student page: the latest class in the last 7 days that has already started, where
 * the student was booked or checked in (the classes `record_injury` accepts). Null when there is none.
 */
export async function latestInjuryClass(studentId: string, now: Date = new Date()): Promise<string | null> {
  const supabase = await createClient();
  const { date: today, time } = bkkParts(now);
  const from = addDays(today, -7);
  const cols = "class_sessions!inner(id, class_date, starts_at, cancelled)";
  const [bookings, checkins] = await Promise.all([
    supabase
      .from("bookings")
      .select(cols)
      .eq("student_id", studentId)
      .neq("status", "cancelled")
      .gte("class_sessions.class_date", from)
      .lte("class_sessions.class_date", today),
    supabase
      .from("attendances")
      .select(cols)
      .eq("student_id", studentId)
      .is("voided_at", null)
      .gte("class_sessions.class_date", from)
      .lte("class_sessions.class_date", today),
  ]);
  if (bookings.error) console.error("[latestInjuryClass] bookings", bookings.error.code);
  if (checkins.error) console.error("[latestInjuryClass] attendances", checkins.error.code);
  const sessions = [...(bookings.data ?? []), ...(checkins.data ?? [])]
    .map((r) => one(r.class_sessions as SessionEmbed | SessionEmbed[] | null))
    .filter((s): s is SessionEmbed => s != null && !s.cancelled && (s.class_date < today || s.starts_at.slice(0, 5) <= time))
    .sort((a, b) => `${b.class_date} ${b.starts_at}`.localeCompare(`${a.class_date} ${a.starts_at}`));
  return sessions[0]?.id ?? null;
}
