import { addDays } from "@registerweb/domain";
import type { Me, Role } from "@/lib/auth";
import type { ClassKind } from "@/lib/class-label";
import { createClient } from "@/lib/supabase/server";
import { rosterRows, type RosterRow } from "./roster";

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export interface SessionTeacher {
  id: string;
  name: string;
}

export interface SessionRow extends ClassKind {
  id: string;
  branch_id: string;
  branch: string;
  /** branch name only, e.g. "สาขาหลัก" */
  branchName: string;
  class_date: string;
  starts_at: string;
  ends_at: string;
  capacity: number | null;
  booked: number;
  checkedIn: number;
  teachers: SessionTeacher[];
  mine: boolean;
}

/** Sessions (not cancelled) from today to today + `days` in my branches (all for admin), with counts and teachers. */
export async function listSessions(me: Me, today: string, days = 7): Promise<SessionRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("class_sessions")
    .select("id, branch_id, class_date, starts_at, ends_at, capacity, class_type, age_min, age_max, branches(code, name)")
    .eq("cancelled", false)
    .gte("class_date", today)
    .lte("class_date", addDays(today, days))
    .order("class_date")
    .order("starts_at");
  if (me.role !== "admin") {
    if (me.branchIds.length === 0) return [];
    query = query.in("branch_id", me.branchIds);
  }
  const { data: sessions, error } = await query;
  if (error) console.error("[listSessions]", error);
  if (!sessions?.length) return [];
  const ids = sessions.map((s) => s.id);

  const [bookingsRes, attRes, teachersRes] = await Promise.all([
    supabase.from("bookings").select("class_session_id").in("class_session_id", ids).in("status", ["booked", "attended"]),
    supabase.from("attendances").select("class_session_id").in("class_session_id", ids).is("voided_at", null),
    supabase
      .from("class_session_teachers")
      .select("class_session_id, teacher_id, profiles!class_session_teachers_teacher_id_fkey(full_name)")
      .in("class_session_id", ids),
  ]);
  if (bookingsRes.error) console.error("[listSessions] bookings", bookingsRes.error);
  if (attRes.error) console.error("[listSessions] attendances", attRes.error);
  if (teachersRes.error) console.error("[listSessions] teachers", teachersRes.error);

  const count = (rows: { class_session_id: string | null }[] | null, id: string) =>
    (rows ?? []).filter((r) => r.class_session_id === id).length;

  const rows = sessions.map((s): SessionRow => {
    const b = one(s.branches);
    const teachers = (teachersRes.data ?? [])
      .filter((t) => t.class_session_id === s.id)
      .map((t) => ({ id: t.teacher_id, name: one(t.profiles)?.full_name ?? "" }));
    return {
      id: s.id,
      branch_id: s.branch_id,
      branch: b ? `${b.code} · ${b.name}` : "",
      branchName: b?.name ?? "",
      class_date: s.class_date,
      starts_at: s.starts_at,
      ends_at: s.ends_at,
      capacity: s.capacity,
      class_type: s.class_type,
      age_min: s.age_min,
      age_max: s.age_max,
      booked: count(bookingsRes.data, s.id),
      checkedIn: count(attRes.data, s.id),
      teachers,
      mine: teachers.some((t) => t.id === me.id),
    };
  });
  // Teachers see the classes they teach first; order inside each group stays by date and time.
  return me.role === "teacher" ? [...rows.filter((r) => r.mine), ...rows.filter((r) => !r.mine)] : rows;
}

export interface Roster {
  session: Omit<SessionRow, "booked" | "checkedIn" | "mine"> & { cancelled: boolean };
  rows: RosterRow[];
  booked: number;
  checkedIn: number;
  /** Booked students who took leave; `staffName` null = the parent recorded it. */
  leaves: { id: string; name: string; staffName: string | null }[];
}

// Staff roster only. The health columns stay on the server: the page gets `care`, which is empty without the consent.
const STUDENT_COLS =
  "id, code, first_name, last_name, nickname, belt_rank_id, belt_ranks(name_th), medical_notes, health_consent_at, emergency_name, emergency_phone, guardians(full_name, phones, sort_order)";

/**
 * One session with its bookings (not cancelled) and every check-in (voided ones too), grouped per student. For staff of
 * the old branch only, a student who moved away is a row without `student`: RLS gives them the booking, not the child.
 * For staff pages: it carries health notes, so no kiosk or parent page may use it.
 */
export async function getRoster(sessionId: string): Promise<Roster | null> {
  const supabase = await createClient();
  const { data: s, error } = await supabase
    .from("class_sessions")
    .select("id, branch_id, class_date, starts_at, ends_at, capacity, cancelled, class_type, age_min, age_max, branches(code, name)")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) console.error("[getRoster]", error);
  if (!s) return null;

  const [bookingsRes, attRes, teachersRes, leaveRes] = await Promise.all([
    supabase
      .from("bookings")
      .select(`id, status, student_id, students(${STUDENT_COLS})`)
      .eq("class_session_id", sessionId)
      .neq("status", "cancelled"),
    supabase
      .from("attendances")
      .select(
        `id, student_id, booking_id, method, reason, is_trial, recorded_at, voided_at, void_reason,
         recorder:profiles!attendances_recorded_by_fkey(full_name),
         voider:profiles!attendances_voided_by_fkey(full_name),
         students(${STUDENT_COLS})`,
      )
      .eq("class_session_id", sessionId)
      .order("recorded_at"),
    supabase
      .from("class_session_teachers")
      .select("teacher_id, profiles!class_session_teachers_teacher_id_fkey(full_name)")
      .eq("class_session_id", sessionId),
    supabase
      .from("bookings")
      .select("id, students(first_name, last_name, nickname), leaver:profiles!bookings_left_by_fkey(full_name, role)")
      .eq("class_session_id", sessionId)
      .eq("status", "cancelled")
      .not("left_at", "is", null)
      // A class the school closed is not leave, even when its booking is locked because a make-up right came with it.
      .eq("holiday_closed", false)
      .order("left_at"),
  ]);
  if (leaveRes.error) console.error("[getRoster] leave", leaveRes.error);
  if (bookingsRes.error) console.error("[getRoster] bookings", bookingsRes.error);
  if (attRes.error) console.error("[getRoster] attendances", attRes.error);
  if (teachersRes.error) console.error("[getRoster] teachers", teachersRes.error);

  const b = one(s.branches);
  return {
    session: {
      id: s.id,
      branch_id: s.branch_id,
      branch: b ? `${b.code} · ${b.name}` : "",
      branchName: b?.name ?? "",
      class_date: s.class_date,
      starts_at: s.starts_at,
      ends_at: s.ends_at,
      capacity: s.capacity,
      class_type: s.class_type,
      age_min: s.age_min,
      age_max: s.age_max,
      cancelled: s.cancelled,
      teachers: (teachersRes.data ?? []).map((t) => ({ id: t.teacher_id, name: one(t.profiles)?.full_name ?? "" })),
    },
    ...rosterRows(bookingsRes.data ?? [], attRes.data ?? []),
    leaves: (leaveRes.data ?? []).map((l) => {
      const st = one(l.students);
      const by = one(l.leaver);
      return {
        id: l.id,
        name: st ? (st.nickname ?? `${st.first_name} ${st.last_name}`) : "–",
        // Staff cannot read a parent's profile, so no readable profile also means the parent recorded it.
        staffName: by && by.role !== "customer" ? by.full_name : null,
      };
    }),
  };
}

export interface BranchStaff {
  id: string;
  name: string;
  role: Role;
}

/** Teachers linked to the branch (profile_branches + profiles), for the class-teachers dialog. */
export async function listBranchStaff(branchId: string): Promise<BranchStaff[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profile_branches")
    .select("profile_id, profiles!inner(id, full_name, role)")
    .eq("branch_id", branchId)
    .in("profiles.role", ["teacher"]);
  if (error) console.error("[listBranchStaff]", error);
  return (data ?? [])
    .map((r) => one(r.profiles))
    .filter((p): p is { id: string; full_name: string; role: Role } => p != null)
    .map((p) => ({ id: p.id, name: p.full_name, role: p.role }))
    .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name, "th") : a.role === "teacher" ? -1 : 1));
}
