import { thaiWeekdayDate } from "@/features/students/format";
import { formatThaiDate } from "@/lib/utils";
import { bkkParts, type Translate } from "./format";

/** "พุธ 16 ธ.ค. 2569 · 17:25 น." for when the injury happened (`injury` translator). */
export function occurredText(t: Translate, iso: string): string {
  const { date, time } = bkkParts(iso);
  return t("when", { date: thaiWeekdayDate(date), time });
}

/** "16 ธ.ค. 18:05 น." */
export function dayClockText(t: Translate, iso: string): string {
  const { date, time } = bkkParts(iso);
  return t("dayClock", { date: formatThaiDate(date, { day: "numeric", month: "short" }), time });
}

/** "17:40 น." when it was on the day of the injury, "17 ธ.ค. 08:10 น." otherwise. */
export function clockText(t: Translate, iso: string, sameDayAs: string): string {
  return bkkParts(iso).date === bkkParts(sameDayAs).date ? t("clock", { time: bkkParts(iso).time }) : dayClockText(t, iso);
}
