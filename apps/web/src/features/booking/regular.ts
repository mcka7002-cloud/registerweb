import { addDays, type ClassType } from "@registerweb/domain";
import { timeRange, weekdaysText, type Translate } from "@/lib/class-label";
import { weekdayOf } from "@/features/portal/calendar";

/**
 * How a package is booked, the same as SQL `_package_mode` (contract MVP3b): weekly = the parent picks regular days once,
 * or books single days (answer 174); single = one class at a time only (unlimited or morning run); staff = only staff book
 * (sold before MVP3a). The screens use it to decide what to offer; the functions check it again (NOT_WEEKLY, NOT_SINGLE).
 */
export type BookingMode = "weekly" | "single" | "staff";

export interface ModePackage {
  sessions_total: number | null;
  weekly_limit: number | null;
  class_types: readonly ClassType[];
}

export function bookingMode(p: ModePackage): BookingMode {
  if (p.sessions_total === null || p.class_types.includes("run")) return "single";
  return p.weekly_limit !== null ? "weekly" : "staff";
}

export interface UsableWindow {
  starts_on: string | null;
  expires_on: string | null;
  must_start_by: string;
}

/** Not past its expiry, or past the day it had to start by (the PACKAGE_EXPIRED rule of the booking functions). */
export function stillUsable(p: UsableWindow, today: string): boolean {
  if (p.expires_on !== null && p.expires_on < today) return false;
  return !(p.starts_on === null && p.must_start_by < today);
}

/**
 * Whether the parent can pick classes for the package on the calendar (M9c). Weekly packages need a session that is not
 * booked yet and no older package in front; the others are offered while usable, as before.
 */
export function canBookByDay(
  p: UsableWindow & { mode: BookingMode; waiting: boolean; sessionsLeft: number | null; booked: number },
  today: string,
): boolean {
  if (p.mode === "staff" || !stillUsable(p, today)) return false;
  return p.mode === "single" || (!p.waiting && (p.sessionsLeft ?? 0) > p.booked);
}

/** One regular class: `class_schedules.weekday` (0 = Sunday) and its times ("17:00:00"). */
export interface RegularSlot {
  weekday: number;
  starts_at: string;
  ends_at: string;
}

const mondayFirst = (a: RegularSlot, b: RegularSlot) =>
  (a.weekday + 6) % 7 - (b.weekday + 6) % 7 || a.starts_at.localeCompare(b.starts_at);

/**
 * "ทุกวันจันทร์และพุธ 17:00–18:00 น." (M2d; D3e passes `" · "` as the separator). When the days have different times,
 * each day follows with its own time: "ทุกวันจันทร์และเสาร์ · จันทร์ 17:00–18:00 น. · เสาร์ 10:00–11:00 น.".
 * `t` is the root translator.
 */
export function regularLine(t: Translate, slots: readonly RegularSlot[], separator = " "): string {
  if (slots.length === 0) return "";
  const sorted = [...slots].sort(mondayFirst);
  const days = weekdaysText(
    t,
    sorted.map((s) => s.weekday),
  );
  const sameTime = sorted.every((s) => s.starts_at === sorted[0].starts_at && s.ends_at === sorted[0].ends_at);
  if (sameTime) return `${days}${separator}${timeRange(t, sorted[0].starts_at, sorted[0].ends_at)}`;
  return [days, ...sorted.map((s) => `${t(`weekday.${s.weekday}`)} ${timeRange(t, s.starts_at, s.ends_at)}`)].join(" · ");
}

/** "17:00–18:00 น." when every slot has the same time, else null (each day then shows its own). */
export function sharedTime(t: Translate, slots: readonly RegularSlot[]): string | null {
  if (slots.length === 0) return null;
  const [a] = slots;
  return slots.every((s) => s.starts_at === a.starts_at && s.ends_at === a.ends_at) ? timeRange(t, a.starts_at, a.ends_at) : null;
}

/**
 * The dates the first-day select of M9 offers: every day from `from` to `to` on one of the chosen weekdays, without the
 * branch's holidays. `choose_regular_classes` checks the date again (FIRST_DATE).
 */
export function firstDayOptions(from: string, to: string, weekdays: readonly number[], holidays: readonly string[] = []): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (weekdays.includes(weekdayOf(d)) && !holidays.includes(d)) out.push(d);
  }
  return out;
}

export interface PlannedDate {
  date: string;
  booked_count: number;
  capacity: number | null;
}

/** The first planned class that is already full (the student will be one over), for the "ศุกร์มี 30 คนแล้ว" line. */
export function firstFull<T extends PlannedDate>(dates: readonly T[]): T | null {
  return dates.find((d) => d.capacity !== null && d.booked_count >= d.capacity) ?? null;
}
