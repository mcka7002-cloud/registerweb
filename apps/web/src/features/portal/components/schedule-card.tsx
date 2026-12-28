import Link from "next/link";
import { CalendarPlus, ChevronRight, History, Phone, Repeat } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { regularLine } from "@/features/booking/regular";
import { classTypesText, sessionKind, timeRange } from "@/lib/class-label";
import { shiftMonth, type Month } from "../calendar";
import { UpcomingLeave } from "@/features/makeup/components/upcoming-leave";
import type { PortalStudent } from "../queries";
import { dayBookingPackages, listMonthBookings, listRegularSlots, regularPackage } from "../schedule-queries";
import { MonthCalendar } from "./month-calendar";

const linkRow =
  "-mx-2 flex min-h-11 items-center gap-2 rounded-md px-2 text-label font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none";

/**
 * M2d "ตารางเรียน" (Figma 344:2000): the weekly line of the regular classes, a button per package booked day by day (M9c),
 * the month calendar of the student's bookings, then the link to history and receipts. With nothing booked and no
 * month chosen it is the M2c card: "ยังไม่มีคลาสที่จองไว้" only (B-013).
 */
export async function ScheduleCard({
  student: s,
  month,
  monthChosen,
  today,
  skipPackageId,
}: {
  student: PortalStudent;
  month: Month;
  /** the parent opened another month (`?m=`), so the calendar shows even when it is empty */
  monthChosen: boolean;
  today: string;
  /** the package the pick-days card above already offers */
  skipPackageId?: string;
}) {
  const [t, tc] = await Promise.all([getTranslations("portal"), getTranslations()]);
  const regular = regularPackage(s, today);
  const [slots, entries] = await Promise.all([listRegularSlots(regular?.regularSchedules ?? []), listMonthBookings(s.id, month)]);
  const byDay = dayBookingPackages(s, today).filter((p) => p.id !== skipPackageId);
  const showCalendar = monthChosen || entries.length > 0 || s.bookings.length > 0;
  const href = (m: Month) => `/portal?s=${s.id}&m=${m}`;

  return (
    <Card className="gap-3 p-5">
      <h2 className="font-sans text-[1.0625rem] font-semibold">{t("schedule.title")}</h2>
      {slots.length > 0 ? (
        <p className="flex items-start gap-2 text-meta text-muted-foreground">
          <Repeat className="mt-0.5 size-[18px] shrink-0" aria-hidden />
          <span className="sr-only">{t("schedule.regular")}</span>
          <span className="min-w-0 flex-1">{regularLine(tc, slots)}</span>
        </p>
      ) : null}
      <UpcomingLeave bookings={s.bookings} today={today} />
      {byDay.map((p) => (
        <Button key={p.id} asChild variant="outline" size="lg" className="w-full whitespace-normal">
          <Link href={`/portal/book/${p.id}`}>
            <CalendarPlus aria-hidden />
            {p.classTypes.includes("run")
              ? t("schedule.bookRun")
              : t(p.mode === "weekly" ? "schedule.bookDays" : "schedule.bookTypes", { types: classTypesText(tc, p.classTypes) })}
          </Link>
        </Button>
      ))}
      {showCalendar ? (
        <MonthCalendar
          key={month}
          month={month}
          today={today}
          prevHref={href(shiftMonth(month, -1))}
          nextHref={href(shiftMonth(month, 1))}
          classes={entries.map((e) => ({
            id: e.id,
            date: e.date,
            status: e.status,
            line: [
              timeRange(tc, e.startsAt, e.endsAt),
              sessionKind(tc, { class_type: e.classType, age_min: e.ageMin, age_max: e.ageMax }),
              e.branchName,
            ]
              .filter(Boolean)
              .join(" · "),
          }))}
        />
      ) : (
        <p className="py-1 text-label">{t("schedule.empty")}</p>
      )}
      <Link href={`/portal/history/${s.id}`} className={linkRow}>
        <History className="size-[18px] shrink-0" aria-hidden />
        <span className="flex-1">{t("history.link")}</span>
        <ChevronRight className="size-[18px] shrink-0" aria-hidden />
      </Link>
    </Card>
  );
}

/** M2d "ข้อมูลติดต่อของฉัน (เบอร์โทร)": a card-sized link to M10 (`/portal/contact`, WS-C). */
export async function ContactLink() {
  const t = await getTranslations("portal.contact");
  return (
    <Link
      href="/portal/contact"
      className="flex min-h-14 items-center gap-3 rounded-xl border bg-card px-5 py-3 text-label font-medium hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <Phone className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
      <span className="flex-1">{t("link")}</span>
      <ChevronRight className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
