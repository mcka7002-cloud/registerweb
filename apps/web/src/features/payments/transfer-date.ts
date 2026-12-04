/** A slip is accepted up to this many days after the transfer (the database refuses more: BAD_TRANSFER_DATE). */
const MAX_DAYS = 30;
const DAY_MS = 86_400_000;

/** Whole days since 1970 of a YYYY-MM-DD calendar day; null for other text and for days such as 31 November. */
function dayNumber(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== value ? null : ms / DAY_MS;
}

export type TransferDateProblem = "invalid" | "future" | "tooOld";

/**
 * Why the database would refuse this transfer day (YYYY-MM-DD); null when it would take it. A parent's day counts
 * back from `today`. Staff correct it when the slip may have waited for weeks, so theirs counts back from `sentOn`, the
 * day the slip was sent: nobody sends a slip before the transfer. Both are Bangkok days (`todayInBangkok`).
 */
export function transferDateProblem(value: string, today: string, sentOn?: string): TransferDateProblem | null {
  const day = dayNumber(value);
  const last = dayNumber(sentOn ?? today);
  if (day === null || last === null) return "invalid";
  if (day > last) return "future";
  return last - day > MAX_DAYS ? "tooOld" : null;
}

/** First day a slip sent on `sentOn` may carry: the `min` of the date field. */
export function earliestTransferDate(sentOn: string): string {
  return new Date(Date.parse(`${sentOn}T00:00:00Z`) - MAX_DAYS * DAY_MS).toISOString().slice(0, 10);
}
