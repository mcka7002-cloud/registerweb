import { addDays, toEpochDay } from "@registerweb/domain";

/** A calendar month, "YYYY-MM". */
export type Month = string;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function monthOf(date: string): Month {
  return date.slice(0, 7);
}

/** The month in the `m` search param, or the month of `today` when it is missing or malformed. */
export function parseMonth(param: string | undefined, today: string): Month {
  return param && MONTH.test(param) ? param : monthOf(today);
}

/** The month `delta` months later (negative = earlier). */
export function shiftMonth(m: Month, delta: number): Month {
  const index = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + delta;
  const year = Math.floor(index / 12);
  return `${String(year).padStart(4, "0")}-${String(index - year * 12 + 1).padStart(2, "0")}`;
}

/** First and last day of the month (YYYY-MM-DD). */
export function monthRange(m: Month): { first: string; last: string } {
  return { first: `${m}-01`, last: addDays(`${shiftMonth(m, 1)}-01`, -1) };
}

/** 0 = Sunday … 6 = Saturday, as `class_schedules.weekday` and Postgres `extract(dow)`. */
export function weekdayOf(date: string): number {
  // 1970-01-01 was a Thursday
  return (((toEpochDay(date) + 4) % 7) + 7) % 7;
}

export interface CalendarDay {
  date: string;
  day: number;
  /** false for the days of the months before and after that fill the first and last week */
  inMonth: boolean;
}

/** The month view of Figma M2d: whole weeks, Sunday first, with the neighbouring months' days greyed out. */
export function monthGrid(m: Month): CalendarDay[][] {
  const { first, last } = monthRange(m);
  const start = addDays(first, -weekdayOf(first));
  const end = addDays(last, 6 - weekdayOf(last));
  const weeks: CalendarDay[][] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (weekdayOf(d) === 0) weeks.push([]);
    weeks[weeks.length - 1].push({ date: d, day: Number(d.slice(8, 10)), inMonth: monthOf(d) === m });
  }
  return weeks;
}

export type BookingStatus = "booked" | "attended" | "absent";
export type DayMark = BookingStatus;

/**
 * The one mark a day gets: a class still to come wins (dot), then an absence (its own mark), then attended (check).
 * Cancelled bookings never reach the calendar.
 */
export function dayMark(statuses: readonly string[]): DayMark | null {
  if (statuses.includes("booked")) return "booked";
  if (statuses.includes("absent")) return "absent";
  if (statuses.includes("attended")) return "attended";
  return null;
}

/**
 * The day opened under the calendar when the month is shown: in this month, the next class from today (or today when
 * none is left); in another month, its first class (or none).
 */
export function defaultDay(m: Month, today: string, classDays: readonly string[]): string | null {
  const mine = classDays.filter((d) => monthOf(d) === m).sort();
  if (monthOf(today) === m) return mine.find((d) => d >= today) ?? today;
  return mine[0] ?? null;
}
