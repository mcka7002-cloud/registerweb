import { getTranslations } from "next-intl/server";
import type { PortalSession } from "@/features/portal/queries";
import { sessionKind, timeRange } from "@/lib/class-label";
import { canLeave, shortDay } from "../dates";
import { LeaveButton } from "./leave-button";

/** The parent's next booked classes, each with "ลาคลาสนี้" while leave is still open. */
export async function UpcomingLeave({ bookings, today }: { bookings: PortalSession[]; today: string }) {
  if (bookings.length === 0) return null;
  const [t, tc] = await Promise.all([getTranslations("makeup"), getTranslations()]);
  const row = (b: PortalSession) => (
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
  );
  const rest = bookings.slice(4);
  return (
    <div className="border-b">
      <ul className="divide-y">{bookings.slice(0, 4).map(row)}</ul>
      {rest.length > 0 ? (
        <details className="border-t">
          <summary className="min-h-11 cursor-pointer py-3 text-label font-medium text-muted-foreground">
            {t("more", { count: rest.length })}
          </summary>
          <ul className="divide-y">{rest.map(row)}</ul>
        </details>
      ) : null}
    </div>
  );
}
