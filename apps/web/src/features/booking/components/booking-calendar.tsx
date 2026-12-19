"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { monthGrid, monthOf, shiftMonth } from "@/features/portal/calendar";
import { formatClassDay } from "@/features/portal/format";
import { cn, formatThaiDate } from "@/lib/utils";

export type MarkKind = "booked" | "picked" | "open";

/** One class of a day: `label` is its start time ("17:00"). */
export interface CalendarMark {
  kind: MarkKind;
  label: string;
}

const DOT: Record<MarkKind, string> = { booked: "bg-foreground", picked: "bg-primary", open: "border border-subtle-foreground" };
const CHIP: Record<MarkKind, string> = {
  booked: "bg-foreground text-primary-foreground",
  picked: "bg-primary text-primary-foreground",
  open: "border border-border text-muted-foreground",
};

/**
 * Month overview of the booking screens: Sunday first, a mark per class (times from `sm` up, dots on a phone), holidays
 * named. With `onSelect` a day can be tapped; without it the calendar only shows. The month is local state and stays
 * between the first and the last month that has something to show.
 */
export function BookingCalendar({
  today,
  marks,
  holidays = [],
  selected,
  onSelect,
}: {
  today: string;
  /** by date (YYYY-MM-DD), in time order */
  marks: Record<string, CalendarMark[]>;
  holidays?: readonly string[];
  selected?: string | null;
  onSelect?: (date: string) => void;
}) {
  const t = useTranslations("booking.calendar");
  const tp = useTranslations("portal.calendar");
  const months = [monthOf(today), ...Object.keys(marks).map(monthOf)].sort();
  const [first, last] = [months[0], months[months.length - 1]];
  const [shown, setShown] = useState(() => monthOf(selected ?? Object.keys(marks).sort()[0] ?? today));
  const month = shown < first ? first : shown > last ? last : shown;
  const monthName = formatThaiDate(`${month}-01`, { month: "long", year: "numeric" });
  const arrow =
    "flex size-11 shrink-0 items-center justify-center rounded-md text-foreground hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-40";

  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2">
        <button type="button" className={arrow} aria-label={t("prev")} disabled={month <= first} onClick={() => setShown(shiftMonth(month, -1))}>
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <p className="min-w-0 flex-1 text-center text-body font-semibold" aria-live="polite">
          {monthName}
        </p>
        <button type="button" className={arrow} aria-label={t("next")} disabled={month >= last} onClick={() => setShown(shiftMonth(month, 1))}>
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>

      <div role="group" aria-label={t("label", { month: monthName })} className="grid grid-cols-7 gap-x-0.5">
        {[0, 1, 2, 3, 4, 5, 6].map((d) => (
          <span key={d} aria-hidden className="pb-1 text-center text-help text-muted-foreground">
            {tp(`weekdays.${d}`)}
          </span>
        ))}
        {monthGrid(month)
          .flat()
          .map((d) => {
            if (!d.inMonth) return <span key={d.date} aria-hidden className="border-t" />;
            const day = marks[d.date] ?? [];
            const holiday = holidays.includes(d.date);
            const on = d.date === selected;
            const label = [formatClassDay(d.date), holiday ? t("holiday") : null, ...day.map((m) => `${m.label} ${t(m.kind)}`)]
              .filter(Boolean)
              .join(" · ");
            const body = (
              <>
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full text-label tabular-nums",
                    on ? "bg-foreground font-semibold text-primary-foreground" : d.date === today ? "border-[1.5px] border-foreground font-semibold" : "",
                    d.date < today && !on && "text-subtle-foreground",
                  )}
                >
                  {d.day}
                </span>
                <span className="flex h-2 items-center gap-0.5 sm:hidden" aria-hidden>
                  {day.slice(0, 4).map((m, i) => (
                    <span key={i} className={cn("size-1.5 rounded-full", DOT[m.kind])} />
                  ))}
                </span>
                <span className="hidden w-full gap-0.5 sm:grid" aria-hidden>
                  {day.map((m, i) => (
                    <span key={i} className={cn("rounded text-[0.6875rem] leading-[1.5] tabular-nums", CHIP[m.kind])}>
                      {m.label}
                    </span>
                  ))}
                </span>
                {holiday ? <span className="text-[0.6875rem] leading-[1.1] text-muted-foreground">{t("holiday")}</span> : null}
              </>
            );
            const cell = "flex min-h-14 flex-col items-center gap-0.5 border-t pt-1 pb-1";
            return onSelect ? (
              <button
                key={d.date}
                type="button"
                aria-pressed={on}
                aria-label={label}
                onClick={() => onSelect(d.date)}
                className={cn(cell, "focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none")}
              >
                {body}
              </button>
            ) : (
              <div key={d.date} role="img" aria-label={label} className={cell}>
                {body}
              </div>
            );
          })}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-help text-muted-foreground" aria-hidden>
        {(onSelect ? (["booked", "picked", "open"] as const) : (["picked"] as const)).map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", DOT[k])} />
            {t(k)}
          </li>
        ))}
      </ul>
    </div>
  );
}
