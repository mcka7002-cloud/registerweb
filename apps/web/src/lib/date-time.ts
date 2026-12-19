/** Pure helpers of DateField and TimeField. Dates are `YYYY-MM-DD` (ค.ศ.), times `HH:MM`, like the native inputs. */

const pad = (n: number) => String(n).padStart(2, "0");

export const toIso = (year: number, month: number, day: number) => {
  const d = new Date(Date.UTC(year, month - 1, day));
  return `${String(d.getUTCFullYear()).padStart(4, "0")}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export const isIsoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && toIso(+v.slice(0, 4), +v.slice(5, 7), +v.slice(8, 10)) === v;

/** Days of a month behind `blank` empty cells, weeks starting on Sunday. */
export function monthGrid(year: number, month: number): { blank: number; days: string[] } {
  const blank = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { blank, days: Array.from({ length: count }, (_, i) => toIso(year, month, i + 1)) };
}

export const inRange = (iso: string, min?: string, max?: string) => (!min || iso >= min) && (!max || iso <= max);

export const clampDate = (iso: string, min?: string, max?: string) => (min && iso < min ? min : max && iso > max ? max : iso);

export function addMonths(year: number, month: number, step: number): { year: number; month: number } {
  const total = year * 12 + (month - 1) + step;
  return { year: Math.floor(total / 12), month: (total % 12) + 1 };
}

/** Years the calendar offers, newest first: the range of `min`/`max`, else 100 years back to 10 ahead. */
export function yearOptions(today: string, shown: number, min?: string, max?: string): number[] {
  const now = +today.slice(0, 4);
  const from = Math.min(min ? +min.slice(0, 4) : now - 100, shown);
  const to = Math.max(max ? +max.slice(0, 4) : now + 10, shown);
  return Array.from({ length: to - from + 1 }, (_, i) => to - i);
}

export const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));

/** Minutes in steps of 5. A value off the step (17:43 from "now" or old data) stays in the list, so it is not hidden. */
export function minuteOptions(current?: string): string[] {
  const steps = Array.from({ length: 12 }, (_, i) => pad(i * 5));
  return !current || steps.includes(current) ? steps : [...steps, current].sort();
}
