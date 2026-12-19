import { addDays, weekStart, type ClassType } from "@registerweb/domain";
import { weekdayOf } from "@/features/portal/calendar";

/**
 * Picking classes on the booking calendar. The screens use these to grey out what cannot be picked; the database checks
 * every rule again (TIME_OVERLAP, WEEKLY_LIMIT, TOO_MANY).
 */
export interface Slot {
  id: string;
  class_date: string;
  starts_at: string;
  ends_at: string;
  class_type: ClassType;
}

/** A class the student already has; `counts` = it uses the picked package's weekly limit. */
export interface BookedSlot {
  class_session_id: string;
  class_date: string;
  starts_at: string;
  ends_at: string;
  counts: boolean;
}

export interface PickContext<S extends Slot> {
  all: readonly S[];
  picked: readonly string[];
  booked: readonly BookedSlot[];
  /** classes that may still be picked in all (bookings already taken off); null = unlimited */
  left: number | null;
  weeklyLimit: number | null;
  /** when the package may be used; left out where the class list is already limited to it */
  window?: PackageWindow;
}

/** `student_packages`: the expiry once it has started, else the duration and the last day to start. */
export interface PackageWindow {
  expires_on: string | null;
  duration_days: number;
  must_start_by: string;
}

export type Block = "booked" | "clash" | "out_of_window" | "week_full" | "none_left" | null;

type Times = Pick<Slot, "class_date" | "starts_at" | "ends_at">;
const overlaps = (a: Times, b: Times) => a.class_date === b.class_date && a.starts_at < b.ends_at && b.starts_at < a.ends_at;

/** The OUT_OF_WINDOW rule of `_book_sessions`: `held` = the classes the package already has or is about to get. */
function outside(date: string, w: PackageWindow, held: readonly { class_date: string }[]): boolean {
  if (w.expires_on !== null) return date > w.expires_on;
  const days = [date, ...held.map((h) => h.class_date)].sort();
  return days[days.length - 1] > addDays(days[0], w.duration_days - 1) || days[0] > w.must_start_by;
}

/** Why `slot` cannot be added to the picks; a picked slot is never blocked (it can be taken off). */
export function blockOf<S extends Slot>(slot: S & { clash?: boolean }, ctx: PickContext<S>): Block {
  if (ctx.booked.some((b) => b.class_session_id === slot.id)) return "booked";
  if (ctx.picked.includes(slot.id)) return null;
  const picked = ctx.all.filter((s) => ctx.picked.includes(s.id));
  if (slot.clash || [...ctx.booked, ...picked].some((o) => overlaps(o, slot))) return "clash";
  if (ctx.window && outside(slot.class_date, ctx.window, [...ctx.booked.filter((b) => b.counts), ...picked])) return "out_of_window";
  if (ctx.weeklyLimit !== null) {
    const week = weekStart(slot.class_date);
    const used = [...ctx.booked.filter((b) => b.counts), ...picked].filter((x) => weekStart(x.class_date) === week).length;
    if (used >= ctx.weeklyLimit) return "week_full";
  }
  if (ctx.left !== null && ctx.picked.length >= ctx.left) return "none_left";
  return null;
}

/** The same weekday, time and class type from the chosen class on, in date order. */
export function seriesOf<S extends Slot>(slotId: string, all: readonly S[]): S[] {
  const first = all.find((s) => s.id === slotId);
  if (!first) return [];
  return all
    .filter(
      (s) =>
        s.class_date >= first.class_date &&
        weekdayOf(s.class_date) === weekdayOf(first.class_date) &&
        s.starts_at === first.starts_at &&
        s.ends_at === first.ends_at &&
        s.class_type === first.class_type,
    )
    .sort((a, b) => a.class_date.localeCompare(b.class_date));
}

/** "ทำซ้ำทุกสัปดาห์": picks the rest of the series; `skipped` = the ones that cannot be booked (already booked ones are not). */
export function repeatWeekly<S extends Slot>(slotId: string, ctx: PickContext<S>): { picked: string[]; skipped: number } {
  const picked = [...ctx.picked];
  let skipped = 0;
  for (const s of seriesOf(slotId, ctx.all)) {
    if (picked.includes(s.id)) continue;
    const block = blockOf(s, { ...ctx, picked });
    if (block === null) picked.push(s.id);
    else if (block !== "booked") skipped += 1;
  }
  return { picked, skipped };
}

/** Whether "ทำซ้ำทุกสัปดาห์" has anything to do: a later class of the series that is not booked yet. */
export function canRepeat<S extends Slot>(slotId: string, ctx: PickContext<S>): boolean {
  return seriesOf(slotId, ctx.all).some((s) => s.id !== slotId && !ctx.booked.some((x) => x.class_session_id === s.id));
}

/** Takes the series off again, keeping the class it was repeated from. */
export function unrepeatWeekly<S extends Slot>(slotId: string, all: readonly S[], picked: readonly string[]): string[] {
  const rest = new Set(seriesOf(slotId, all).map((s) => s.id));
  rest.delete(slotId);
  return picked.filter((id) => !rest.has(id));
}
