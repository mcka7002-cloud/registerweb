import type { ClassType } from "@registerweb/domain";
import { stillUsable, type RegularSlot } from "@/features/booking/regular";
import { createClient } from "@/lib/supabase/server";
import { monthRange, type BookingStatus, type Month } from "./calendar";
import type { PortalPackage, PortalStudent } from "./queries";

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export interface CalendarEntry {
  id: string;
  date: string;
  startsAt: string;
  endsAt: string;
  classType: ClassType;
  ageMin: number | null;
  ageMax: number | null;
  status: BookingStatus;
  branchName: string | null;
}

/** M2d calendar: the student's bookings in the month that are not cancelled (RLS `bookings_read`: the parent's own child). */
export async function listMonthBookings(studentId: string, month: Month): Promise<CalendarEntry[]> {
  const supabase = await createClient();
  const { first, last } = monthRange(month);
  const { data, error } = await supabase
    .from("bookings")
    .select("id, status, class_sessions!inner(class_date, starts_at, ends_at, class_type, age_min, age_max, branches(name))")
    .eq("student_id", studentId)
    .neq("status", "cancelled")
    .gte("class_sessions.class_date", first)
    .lte("class_sessions.class_date", last);
  if (error) console.error("[listMonthBookings]", error);
  return (data ?? [])
    .flatMap((b) => {
      const s = one(b.class_sessions);
      if (!s || b.status === "cancelled") return [];
      return {
        id: b.id,
        date: s.class_date,
        startsAt: s.starts_at,
        endsAt: s.ends_at,
        classType: s.class_type,
        ageMin: s.age_min,
        ageMax: s.age_max,
        status: b.status,
        branchName: one(s.branches)?.name ?? null,
      };
    })
    .sort((a, b) => (a.date + a.startsAt).localeCompare(b.date + b.startsAt));
}

/** The weekly classes of a package for the "ทุกวันจันทร์และพุธ" line (`class_schedules` is readable by every role). */
export async function listRegularSlots(scheduleIds: readonly string[]): Promise<RegularSlot[]> {
  if (scheduleIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("class_schedules").select("weekday, starts_at, ends_at").in("id", [...scheduleIds]);
  if (error) console.error("[listRegularSlots]", error);
  return data ?? [];
}

/** Whether the package has a booking that is not cancelled (any date). */
export async function packageHasBookings(packageId: string): Promise<boolean> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("student_package_id", packageId)
    .neq("status", "cancelled");
  if (error) console.error("[packageHasBookings]", error);
  return (count ?? 0) > 0;
}

/**
 * M2c: the package in use when it is weekly, still usable, not waiting for an older one, and nobody has picked its days or
 * booked it yet (the conditions of `choose_regular_classes`, which checks them again). null = no card.
 */
export async function packageNeedingDays(s: PortalStudent, today: string): Promise<PortalPackage | null> {
  const p = s.packages[0];
  if (!p || p.mode !== "weekly" || p.regularSchedules !== null || p.waiting) return null;
  if (!stillUsable({ starts_on: p.startsOn, expires_on: p.expiresOn, must_start_by: p.mustStartBy }, today)) return null;
  return (await packageHasBookings(p.id)) ? null : p;
}

/** Packages the parent books one class at a time (M9c): unlimited or morning run, still usable. */
export function singlePackages(s: PortalStudent, today: string): PortalPackage[] {
  return s.packages.filter(
    (p) => p.mode === "single" && stillUsable({ starts_on: p.startsOn, expires_on: p.expiresOn, must_start_by: p.mustStartBy }, today),
  );
}

/** The weekly package whose regular days the home page names: the one in use first. */
export function regularPackage(s: PortalStudent, today: string): PortalPackage | null {
  return (
    s.packages.find(
      (p) =>
        p.mode === "weekly" &&
        p.regularSchedules !== null &&
        stillUsable({ starts_on: p.startsOn, expires_on: p.expiresOn, must_start_by: p.mustStartBy }, today),
    ) ?? null
  );
}
