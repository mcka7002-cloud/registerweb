/** Timestamp (timestamptz ISO) as Thai date + time in Bangkok time. */
export function formatThaiDateTime(iso: string): string {
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(new Date(iso));
}

/** Whole years between a birth date and `today` (both YYYY-MM-DD), for "อายุ 6 ปี". Display only. */
export function ageInYears(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** "17:00:00" → "17:00" */
export const hhmm = (time: string) => time.slice(0, 5);
