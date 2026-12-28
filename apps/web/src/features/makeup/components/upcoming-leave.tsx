import { getTranslations } from "next-intl/server";
import type { PortalSession } from "@/features/portal/queries";
import { sessionKind, timeRange } from "@/lib/class-label";
import { canLeave, shortDay } from "../dates";
import { LeaveButton } from "./leave-button";

/** The parent's next booked classes, each with "ลาคลาสนี้" while leave is still open. */
export async function UpcomingLeave({ bookings, today }: { bookings: PortalSession[]; today: string }) {
  if (bookings.length === 0) return null;
  const [t, tc] = await Promise.all([getTranslations("makeup"), getTranslations()]);
  return (
    <ul className="divide-y border-b">
      {bookings.slice(0, 4).map((b) => (
        <li key={b.id} className="flex items-center gap-3 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-label font-medium tabular-nums">
              {shortDay(b.classDate)} · {timeRange(tc, b.startsAt, b.endsAt)}
            </span>
            <span className="block text-meta text-muted-foreground">
              {canLeave(b.classDate, today)
                ? sessionKind(tc, { class_type: b.classType, age_min: b.ageMin, age_max: b.ageMax })
                : t("tooLateRow")}
            </span>
          </span>
          {canLeave(b.classDate, today) ? <LeaveButton bookingId={b.id} day={shortDay(b.classDate)} label={t("leave")} /> : null}
        </li>
      ))}
    </ul>
  );
}
