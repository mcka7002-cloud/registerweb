import { formatThaiDate } from "@/lib/utils";

/** "จันทร์ 16 พ.ย. 2569" for a class date (YYYY-MM-DD). */
export function formatClassDay(date: string): string {
  const weekday = formatThaiDate(date, { weekday: "long" }).replace(/^วัน/, "");
  return `${weekday} ${formatThaiDate(date)}`;
}

/** "จันทร์ 21 ธ.ค." for a date inside a sentence about the next weeks (D3f preview line). */
export function formatClassDayShort(date: string): string {
  const weekday = formatThaiDate(date, { weekday: "long" }).replace(/^วัน/, "");
  return `${weekday} ${formatThaiDate(date, { day: "numeric", month: "short" })}`;
}

/** "17:00" from a Postgres time ("17:00:00"). */
export const hhmm = (time: string) => time.slice(0, 5);
