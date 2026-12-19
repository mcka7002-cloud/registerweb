"use client";

import { useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea, QueryLink } from "@/components/pending-nav";
import { StatusPill, type StatusTone } from "@/components/ui/status-pill";
import { cn, formatThaiDate } from "@/lib/utils";
import { dayMark, defaultDay, monthGrid, type BookingStatus, type DayMark } from "../calendar";
import { formatClassDay } from "../format";

export interface CalendarClass {
  id: string;
  date: string;
  status: BookingStatus;
  /** "17:00–18:00 น. · เบสิค · สาขาหลัก" */
  line: string;
}

const TONE: Record<BookingStatus, StatusTone> = { booked: "ok", attended: "ok", absent: "danger" };

/** Booked = ink dot, attended = green check, absent = red dot (Figma M2d legend). */
function Mark({ mark }: { mark: DayMark }) {
  if (mark === "attended") return <Check className="size-3.5 text-success-foreground" strokeWidth={3} aria-hidden />;
  return <span aria-hidden className={cn("size-1.5 rounded-full", mark === "absent" ? "bg-primary" : "bg-foreground")} />;
}

/**
 * M2d month calendar (Figma 344:2000): Sunday first, today ringed with "วันนี้" under it, a mark per class day, the
 * legend, and the chosen day's classes below. Previous and next month are links (`?m=YYYY-MM`), so the server loads
 * that month's bookings; the chosen day is local state.
 */
export function MonthCalendar({
  month,
  today,
  prevHref,
  nextHref,
  classes,
}: {
  month: string;
  today: string;
  prevHref: string;
  nextHref: string;
  classes: CalendarClass[];
}) {
  const t = useTranslations("portal.calendar");
  const weeks = monthGrid(month);
  const [selected, setSelected] = useState<string | null>(() =>
    defaultDay(
      month,
      today,
      classes.map((c) => c.date),
    ),
  );
  const byDay = new Map<string, CalendarClass[]>();
  for (const c of classes) byDay.set(c.date, [...(byDay.get(c.date) ?? []), c]);
  const monthName = formatThaiDate(`${month}-01`, { month: "long", year: "numeric" });
  const chosen = selected ? (byDay.get(selected) ?? []) : [];
  const todayLabel = <span className="text-[0.6875rem] leading-[1.1] font-medium">{t("today")}</span>;
  const arrow =
    "flex size-11 shrink-0 items-center justify-center rounded-md text-foreground hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none";

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <QueryLink scope="calendar" href={prevHref} scroll={false} aria-label={t("prev")} className={arrow}>
          <ChevronLeft className="size-5" aria-hidden />
        </QueryLink>
        <p className="min-w-0 flex-1 text-center text-body font-semibold" aria-live="polite">
          {monthName}
        </p>
        <QueryLink scope="calendar" href={nextHref} scroll={false} aria-label={t("next")} className={arrow}>
          <ChevronRight className="size-5" aria-hidden />
        </QueryLink>
      </div>

      <PendingArea scope="calendar" fallback={<PageSkeleton kind="panel" />}>
        <div role="group" aria-label={t("label", { month: monthName })} className="-mx-4 grid grid-cols-7">
          {[0, 1, 2, 3, 4, 5, 6].map((d) => (
            <span key={d} aria-hidden className="pb-1 text-center text-help text-muted-foreground">
              {t(`weekdays.${d}`)}
            </span>
          ))}
          {weeks.flat().map((d) => {
            if (!d.inMonth) {
              return (
                <span key={d.date} aria-hidden className="flex min-h-14 justify-center pt-1 text-label text-subtle-foreground tabular-nums">
                  <span className="flex size-9 items-center justify-center">{d.day}</span>
                </span>
              );
            }
            const dayClasses = byDay.get(d.date) ?? [];
            const mark = dayMark(dayClasses.map((c) => c.status));
            const isToday = d.date === today;
            const on = d.date === selected;
            const label = [formatClassDay(d.date), isToday ? t("today") : null, mark ? t(`legend.${mark}`) : null].filter(Boolean).join(" · ");
            return (
              <button
                key={d.date}
                type="button"
                aria-pressed={on}
                aria-label={label}
                onClick={() => setSelected(d.date)}
                className="flex min-h-14 flex-col items-center gap-0.5 rounded-md pt-1 pb-0.5 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
              >
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full text-label tabular-nums",
                    on ? "bg-foreground font-semibold text-primary-foreground" : isToday ? "border-[1.5px] border-foreground font-semibold" : "",
                  )}
                >
                  {d.day}
                </span>
                <span className="flex h-3.5 items-center justify-center">{mark ? <Mark mark={mark} /> : isToday ? todayLabel : null}</span>
                {isToday && mark ? todayLabel : null}
              </button>
            );
          })}
        </div>

        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-help text-muted-foreground" aria-hidden>
          {(["booked", "attended", "absent"] as const).map((m) => (
            <li key={m} className="flex items-center gap-1.5">
              <span className="flex size-3.5 items-center justify-center">
                <Mark mark={m} />
              </span>
              {t(`legend.${m}`)}
            </li>
          ))}
        </ul>

        {selected ? (
          <div className="grid gap-1 rounded-lg bg-muted px-4 py-3" aria-live="polite">
            <p className="text-label font-semibold">{formatClassDay(selected)}</p>
            {chosen.length === 0 ? (
              <p className="text-meta text-muted-foreground">{t("noClass")}</p>
            ) : (
              <ul className="grid gap-1.5">
                {chosen.map((c) => (
                  <li key={c.id} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 text-meta text-muted-foreground">{c.line}</span>
                    <StatusPill tone={TONE[c.status]}>{t(`status.${c.status}`)}</StatusPill>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </PendingArea>
    </div>
  );
}
