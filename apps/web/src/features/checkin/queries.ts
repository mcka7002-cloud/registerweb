import type { Me } from "@/lib/auth";
import type { ClassKind } from "@/lib/class-label";
import { createClient } from "@/lib/supabase/server";
import { bangkokHhmm } from "./kiosk";

export interface KioskBranch {
  id: string;
  name: string;
}

export interface KioskSession extends ClassKind {
  id: string;
  startsAt: string;
  endsAt: string;
}

/** Branches this user may run the kiosk for: admin = all, others = their profile_branches. */
export async function listKioskBranches(me: Me): Promise<KioskBranch[]> {
  if (me.role !== "admin" && me.branchIds.length === 0) return [];
  const supabase = await createClient();
  let query = supabase.from("branches").select("id, name").order("code");
  if (me.role !== "admin") query = query.in("id", me.branchIds);
  const { data, error } = await query;
  if (error) console.error("[listKioskBranches]", error);
  return data ?? [];
}

/** Class sessions of one branch on one date (not cancelled), by start time. */
export async function listSessions(branchId: string, date: string): Promise<KioskSession[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("class_sessions")
    .select("id, starts_at, ends_at, class_type, age_min, age_max")
    .eq("branch_id", branchId)
    .eq("class_date", date)
    .eq("cancelled", false)
    .order("starts_at");
  if (error) console.error("[listSessions]", error);
  return (data ?? []).map(({ starts_at, ends_at, ...s }) => ({ ...s, startsAt: starts_at, endsAt: ends_at }));
}

/** A student booked into the session, keyed by students.code (what the card's barcode and QR hold). */
export interface BoardStudent {
  name: string;
  beltRankId: number;
  /** "17:02" when checked in to this session, else null. */
  checkedInAt: string | null;
}

export interface BoardCheckin {
  id: string;
  name: string;
  beltRankId: number;
  /** "17:02" */
  at: string;
}

/** The kiosk's left panel for one session: class teachers, "มาแล้ว / จองไว้", latest check-ins, roster by code. */
export interface SessionBoard {
  teachers: string[];
  attended: number;
  booked: number;
  recent: BoardCheckin[];
  roster: Record<string, BoardStudent>;
}

type StudentRow = { code: string; nickname: string | null; first_name: string; belt_rank_id: number } | null;

const studentName = (s: NonNullable<StudentRow>) => s.nickname?.trim() || s.first_name;

/**
 * Reads bookings, attendances, students and class_session_teachers, which RLS opens to staff only (`is_staff()`).
 * The kiosk role gets no rows from them, so the page does not call this for it.
 */
export async function getSessionBoard(sessionId: string): Promise<SessionBoard> {
  const supabase = await createClient();
  const [teachersRes, bookingsRes, attendancesRes] = await Promise.all([
    supabase.from("class_session_teachers").select("profiles(full_name)").eq("class_session_id", sessionId),
    supabase
      .from("bookings")
      .select("student_id, students(code, nickname, first_name, belt_rank_id)")
      .eq("class_session_id", sessionId)
      .neq("status", "cancelled"),
    supabase
      .from("attendances")
      .select("id, student_id, scanned_at, students(code, nickname, first_name, belt_rank_id)")
      .eq("class_session_id", sessionId)
      .is("voided_at", null)
      .order("scanned_at", { ascending: false }),
  ]);
  if (teachersRes.error) console.error("[getSessionBoard] teachers", teachersRes.error);
  if (bookingsRes.error) console.error("[getSessionBoard] bookings", bookingsRes.error);
  if (attendancesRes.error) console.error("[getSessionBoard] attendances", attendancesRes.error);

  const teachers = (teachersRes.data ?? [])
    .map((r) => (r.profiles as { full_name: string } | null)?.full_name?.trim())
    .filter((n): n is string => !!n);

  const attendances = (attendancesRes.data ?? []).map((a) => ({
    id: a.id,
    at: bangkokHhmm(a.scanned_at),
    student: a.students as StudentRow,
  }));

  const roster: Record<string, BoardStudent> = {};
  for (const b of bookingsRes.data ?? []) {
    const s = b.students as StudentRow;
    if (s) roster[s.code] = { name: studentName(s), beltRankId: s.belt_rank_id, checkedInAt: null };
  }
  // Oldest first, so the first check-in of a student wins.
  for (const a of [...attendances].reverse()) {
    const s = a.student;
    if (!s) continue;
    const entry = (roster[s.code] ??= { name: studentName(s), beltRankId: s.belt_rank_id, checkedInAt: null });
    entry.checkedInAt ??= a.at;
  }

  return {
    teachers,
    attended: attendances.length,
    booked: bookingsRes.data?.length ?? 0,
    recent: attendances
      .filter((a) => a.student)
      .slice(0, 3)
      .map((a) => ({ id: a.id, name: studentName(a.student!), beltRankId: a.student!.belt_rank_id, at: a.at })),
    roster,
  };
}
