import { formatThaiDate } from "@/lib/utils";

/** "15 พ.ย. 2569 21:43" (Bangkok time) for a timestamp such as orders.created_at. */
export function formatThaiDateTime(iso: string): string {
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Bangkok",
  }).format(new Date(iso));
}

/** "จันทร์ 16 พ.ย. 2569" for a class date (YYYY-MM-DD). */
export function formatClassDay(date: string): string {
  const weekday = formatThaiDate(date, { weekday: "long" }).replace(/^วัน/, "");
  return `${weekday} ${formatThaiDate(date)}`;
}

/** "17:00" from a Postgres time ("17:00:00"). */
export const hhmm = (time: string) => time.slice(0, 5);
