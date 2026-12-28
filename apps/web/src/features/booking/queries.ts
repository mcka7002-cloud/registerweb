import { addDays, type ClassType } from "@registerweb/domain";
import type { ClassKind } from "@/lib/class-label";
import { currentPackage } from "@/lib/current-package";
import { callRpc } from "@/lib/rpc";
import { createClient } from "@/lib/supabase/server";
import { bookingMode, stillUsable, type RegularSlot } from "./regular";

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export interface TodaySession extends ClassKind {
  id: string;
  branch: string;
  starts_at: string;
  ends_at: string;
  capacity: number | null;
  booked: number;
  attended: number;
}

/** Today's (not cancelled) class sessions in the given branches, with booking counts (bookings via RLS). */
export async function listTodaySessions(branchIds: string[] | "all", today: string): Promise<TodaySession[]> {
  const supabase = await createClient();
  let query = supabase
    .from("class_sessions")
    .select("id, starts_at, ends_at, capacity, class_type, age_min, age_max, branches(code, name)")
    .eq("class_date", today)
    .eq("cancelled", false)
    .order("starts_at");
  if (branchIds !== "all") {
    if (branchIds.length === 0) return [];
    query = query.in("branch_id", branchIds);
  }
  const { data: sessions, error } = await query;
  if (error) console.error("[listTodaySessions]", error);
  if (!sessions?.length) return [];

  const { data: bookings, error: bErr } = await supabase
    .from("bookings")
    .select("class_session_id, status")
    .in(
      "class_session_id",
      sessions.map((s) => s.id),
    )
    .in("status", ["booked", "attended"]);
  if (bErr) console.error("[listTodaySessions] bookings", bErr);

  return sessions.map((s) => {
    const mine = (bookings ?? []).filter((b) => b.class_session_id === s.id);
    const attended = mine.filter((b) => b.status === "attended").length;
    const b = one(s.branches);
    return {
      id: s.id,
      branch: b ? `${b.code} · ${b.name}` : "",
      starts_at: s.starts_at,
      ends_at: s.ends_at,
      capacity: s.capacity,
      class_type: s.class_type,
      age_min: s.age_min,
      age_max: s.age_max,
      // "booked" counts everyone with a seat (still booked or already attended)
      booked: mine.length,
      attended,
    };
  });
}

export interface SessionOption extends ClassKind {
  id: string;
  class_date: string;
  starts_at: string;
  ends_at: string;
}

/** Upcoming class sessions of a branch for the booking dialog (today .. +days). */
export async function listUpcomingSessions(branchId: string, today: string, days = 60): Promise<SessionOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("class_sessions")
    .select("id, class_date, starts_at, ends_at, class_type, age_min, age_max")
    .eq("branch_id", branchId)
    .eq("cancelled", false)
    .gte("class_date", today)
    .lte("class_date", addDays(today, days))
    .order("class_date")
    .order("starts_at");
  if (error) console.error("[listUpcomingSessions]", error);
  return data ?? [];
}

export interface StudentBooking extends ClassKind {
  id: string;
  status: string;
  student_package_id: string;
  class_session_id: string;
  is_makeup: boolean;
  class_date: string;
  starts_at: string;
  ends_at: string;
}

/** The student's bookings with class date `from` or later (any status but cancelled). */
export async function listBookingsFrom(studentId: string, from: string): Promise<StudentBooking[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("id, status, student_package_id, class_session_id, is_makeup, class_sessions!inner(class_date, starts_at, ends_at, class_type, age_min, age_max)")
    .eq("student_id", studentId)
    .neq("status", "cancelled")
    .gte("class_sessions.class_date", from);
  if (error) console.error("[listBookingsFrom]", error);
  return (data ?? [])
    .flatMap((b) => {
      const s = one(b.class_sessions);
      if (!s) return [];
      return {
        id: b.id,
        status: b.status,
        student_package_id: b.student_package_id,
        class_session_id: b.class_session_id,
        is_makeup: b.is_makeup,
        ...s,
      };
    })
    .sort((a, b) => (a.class_date + a.starts_at).localeCompare(b.class_date + b.starts_at));
}

/** A schedule `regular_class_options` offers (M9, D3f). */
export interface RegularOption {
  id: string;
  weekday: number;
  starts_at: string;
  ends_at: string;
  class_type: ClassType;
  age_min: number | null;
  age_max: number | null;
  capacity: number | null;
  age_fits: boolean;
  was_regular: boolean;
}

/** `regular_class_options(p_package)`: parents get only the schedules that fit the age or were regular before. */
export interface RegularOptions {
  mode: "weekly";
  days_to_pick: number;
  first_from: string | null;
  first_to: string | null;
  queued: boolean;
  age: number;
  schedules: RegularOption[];
}

/** `bookable_sessions(p_package)` for M9c. */
export interface BookableSessions {
  /** null = unlimited */
  left: number | null;
  booked: number;
  /** this week's classes before today: not in `sessions`, still counted in the weekly limit */
  earlier: { id: string; class_date: string; starts_at: string; ends_at: string }[];
  last_day: string | null;
  sessions: {
    id: string;
    class_date: string;
    starts_at: string;
    ends_at: string;
    class_type: ClassType;
    age_min: number | null;
    age_max: number | null;
    mine: boolean;
    full: boolean;
    /** overlaps one of the student's bookings (any package) */
    clash: boolean;
  }[];
}

export interface PackageForBooking {
  id: string;
  branch_id: string;
  branch_name: string | null;
  sessions_total: number | null;
  sessions_used: number;
  sessions_lost: number;
  bonus_sessions: number;
  duration_days: number;
  class_types: ClassType[];
  weekly_limit: number | null;
  regular_schedules: string[] | null;
  status: string;
  student: { id: string; full_name: string; nickname: string | null };
}

/** A package with its student and branch, when the signed-in account may read it (RLS: a parent's own child, staff). */
export async function getPackageForBooking(packageId: string): Promise<PackageForBooking | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("student_packages")
    .select(
      "id, branch_id, sessions_total, sessions_used, sessions_lost, bonus_sessions, duration_days, class_types, weekly_limit, regular_schedules, status, branches(name), students(id, first_name, last_name, nickname)",
    )
    .eq("id", packageId)
    .maybeSingle();
  if (error) console.error("[getPackageForBooking]", error);
  const s = one(data?.students);
  if (!data || !s) return null;
  return {
    id: data.id,
    branch_id: data.branch_id,
    branch_name: one(data.branches)?.name ?? null,
    sessions_total: data.sessions_total,
    sessions_used: data.sessions_used,
    sessions_lost: data.sessions_lost,
    bonus_sessions: data.bonus_sessions,
    duration_days: data.duration_days,
    class_types: data.class_types,
    weekly_limit: data.weekly_limit,
    regular_schedules: data.regular_schedules,
    status: data.status,
    student: { id: s.id, full_name: `${s.first_name} ${s.last_name}`, nickname: s.nickname },
  };
}

export interface RegularCardPackage {
  id: string;
  sessions_total: number | null;
  duration_days: number;
  class_types: ClassType[];
  weekly_limit: number;
  remaining: number;
  expires_on: string | null;
  regular_schedules: string[] | null;
  regular_set_at: string | null;
  /** who chose or changed the regular classes: a parent, a named staff member, or a profile this caller cannot read */
  set_by: { kind: "parent" } | { kind: "staff"; name: string } | { kind: "unknown" } | null;
  /** the last class still booked, for "จองไว้ถึง…" */
  booked_until: string | null;
  /** the first class still booked from today, the default "from" of D3f */
  next_booked: string | null;
  /** `regular_class_options` for staff: every schedule of the branch the package can use, marked */
  options: RegularOptions | null;
}

export interface RegularCardData {
  studentName: string;
  /** the package in use first */
  packages: RegularCardPackage[];
  /** the regular classes of the first package */
  slots: RegularSlot[];
  /** per schedule: the most students booked in one of its classes in the next four weeks */
  bookedMost: Record<string, number>;
}

/**
 * D3e "คาบประจำ" and the D3f dialog: the student's weekly packages that can still be used (RLS: staff of the branch), with
 * what `regular_class_options` offers for each. null = no weekly package, so the card is not shown.
 */
export async function getRegularCard(studentId: string, today: string): Promise<RegularCardData | null> {
  const supabase = await createClient();
  const [{ data: rows, error }, { data: student, error: sErr }] = await Promise.all([
    supabase
      .from("student_packages")
      .select(
        "id, sessions_total, sessions_used, sessions_lost, bonus_sessions, duration_days, class_types, weekly_limit, starts_on, expires_on, must_start_by, created_at, regular_schedules, regular_set_by, regular_set_at",
      )
      .eq("student_id", studentId)
      .eq("status", "active"),
    supabase.from("students").select("first_name, nickname").eq("id", studentId).maybeSingle(),
  ]);
  if (error) console.error("[getRegularCard] student_packages", error);
  if (sErr) console.error("[getRegularCard] students", sErr);

  const weekly = (rows ?? [])
    .filter((p) => bookingMode(p) === "weekly" && stillUsable(p, today))
    .map((p) => ({ ...p, remaining: (p.sessions_total ?? 0) + p.bonus_sessions - p.sessions_used - p.sessions_lost }));
  if (weekly.length === 0) return null;
  const inUse = currentPackage(weekly);
  const ordered = inUse ? [inUse, ...weekly.filter((p) => p.id !== inUse.id)] : weekly;
  const ids = ordered.map((p) => p.id);
  const setters = [...new Set(ordered.map((p) => p.regular_set_by).filter((x): x is string => x !== null))];

  const [bookingsRes, profilesRes, options, slotsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("student_package_id, class_sessions!inner(class_date)")
      .in("student_package_id", ids)
      .eq("status", "booked")
      .gte("class_sessions.class_date", today),
    setters.length > 0 ? supabase.from("profiles").select("id, full_name, role").in("id", setters) : Promise.resolve({ data: [], error: null }),
    Promise.all(ordered.map((p) => callRpc<RegularOptions>("regular_class_options", { p_package: p.id }))),
    ordered[0].regular_schedules?.length
      ? supabase.from("class_schedules").select("weekday, starts_at, ends_at").in("id", ordered[0].regular_schedules)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (bookingsRes.error) console.error("[getRegularCard] bookings", bookingsRes.error);
  if (profilesRes.error) console.error("[getRegularCard] profiles", profilesRes.error);
  if (slotsRes.error) console.error("[getRegularCard] class_schedules", slotsRes.error);

  const dates = (pid: string) =>
    (bookingsRes.data ?? [])
      .filter((b) => b.student_package_id === pid)
      .flatMap((b) => {
        const s = one(b.class_sessions);
        return s ? [s.class_date] : [];
      })
      .sort();
  const profiles = profilesRes.data ?? [];

  // "เต็มแล้ว N คน": the fullest class of each offered schedule in the next four weeks (bookings by RLS: the branch's staff)
  const scheduleIds = [...new Set(options.flatMap((o) => (o.ok ? o.data.schedules.map((s) => s.id) : [])))];
  const bookedMost: Record<string, number> = {};
  if (scheduleIds.length > 0) {
    const { data: sessions, error: seErr } = await supabase
      .from("class_sessions")
      .select("id, schedule_id")
      .in("schedule_id", scheduleIds)
      .eq("cancelled", false)
      .gte("class_date", today)
      .lte("class_date", addDays(today, 27));
    if (seErr) console.error("[getRegularCard] class_sessions", seErr);
    if (sessions?.length) {
      const { data: seats, error: stErr } = await supabase
        .from("bookings")
        .select("class_session_id")
        .in(
          "class_session_id",
          sessions.map((s) => s.id),
        )
        .neq("status", "cancelled");
      if (stErr) console.error("[getRegularCard] seats", stErr);
      const perSession = new Map<string, number>();
      for (const b of seats ?? []) perSession.set(b.class_session_id, (perSession.get(b.class_session_id) ?? 0) + 1);
      for (const s of sessions) {
        if (!s.schedule_id) continue;
        bookedMost[s.schedule_id] = Math.max(bookedMost[s.schedule_id] ?? 0, perSession.get(s.id) ?? 0);
      }
    }
  }

  return {
    studentName: student?.nickname || student?.first_name || "",
    slots: slotsRes.data ?? [],
    bookedMost,
    packages: ordered.map((p, n) => {
      const mine = dates(p.id);
      const who = p.regular_set_by ? profiles.find((x) => x.id === p.regular_set_by) : undefined;
      return {
        id: p.id,
        sessions_total: p.sessions_total,
        duration_days: p.duration_days,
        class_types: p.class_types,
        weekly_limit: p.weekly_limit ?? 0,
        remaining: p.remaining,
        expires_on: p.expires_on,
        regular_schedules: p.regular_schedules,
        regular_set_at: p.regular_set_at,
        set_by: !p.regular_set_by
          ? null
          : !who
            ? { kind: "unknown" }
            : who.role === "customer"
              ? { kind: "parent" }
              : { kind: "staff", name: who.full_name },
        booked_until: mine[mine.length - 1] ?? null,
        next_booked: mine[0] ?? null,
        options: options[n].ok ? options[n].data : null,
      };
    }),
  };
}

/** Holidays of the branch (and of every branch) between two days, for the first-day select of M9. */
export async function listHolidays(branchId: string, from: string, to: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("holidays")
    .select("holiday_date")
    .or(`branch_id.is.null,branch_id.eq.${branchId}`)
    .gte("holiday_date", from)
    .lte("holiday_date", to);
  if (error) console.error("[listHolidays]", error);
  return (data ?? []).map((h) => h.holiday_date);
}
