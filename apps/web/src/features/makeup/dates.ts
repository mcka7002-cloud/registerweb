import { addDays } from "@registerweb/domain";
import { formatThaiDate } from "@/lib/utils";

/** "พ. 30 ธ.ค." */
export const shortDay = (date: string) => formatThaiDate(date, { weekday: "short", day: "numeric", month: "short" });

/** Leave closes at the end of the day two days before the class (answer 71); SQL `take_leave` enforces it. */
export const canLeave = (classDate: string, today: string) => classDate >= addDays(today, 2);
