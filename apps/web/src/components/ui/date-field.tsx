"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { moveFocus, PickerShell, usePickerValue, type PickerProps } from "@/components/ui/picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addMonths, clampDate, inRange, isIsoDate, monthGrid, toIso, yearOptions } from "@/lib/date-time";
import { cn, formatThaiDate, todayInBangkok } from "@/lib/utils";

const MONTHS = Array.from({ length: 12 }, (_, i) => formatThaiDate(toIso(2026, i + 1, 1), { month: "long" }));
/** 2026-02-01 is a Sunday */
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => formatThaiDate(toIso(2026, 2, i + 1), { weekday: "narrow" }));
const buddhistYear = (year: number) => year + 543;

/** A date box with a Thai calendar (พ.ศ.). The value stays `YYYY-MM-DD`; days outside `min`/`max` cannot be picked. */
export function DateField({ min, max, ...props }: PickerProps & { min?: string; max?: string }) {
  const t = useTranslations("picker");
  const [value, setValue] = usePickerValue(props);
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState({ year: 2026, month: 1 });
  const today = todayInBangkok();
  const selected = isIsoDate(value) ? value : "";
  const { blank, days } = monthGrid(view.year, view.month);
  const monthStart = toIso(view.year, view.month, 1);
  const monthEnd = days[days.length - 1]!;
  // the one day Tab lands on; arrows move from there
  const tabDay = days.includes(selected) ? selected : days.find((d) => inRange(d, min, max));

  function onOpenChange(next: boolean) {
    if (next) {
      const start = selected || clampDate(today, min, max);
      setView({ year: +start.slice(0, 4), month: +start.slice(5, 7) });
    }
    setOpen(next);
  }

  const pick = (next: string) => {
    setValue(next);
    setOpen(false);
  };
  // a month or year picked from the lists never lands on a month with no day to pick
  const show = (year: number, month: number) => {
    const first = clampDate(toIso(year, month, 1), min?.slice(0, 7).concat("-01"), max);
    setView({ year: +first.slice(0, 4), month: +first.slice(5, 7) });
  };
  const monthAllowed = (month: number) => {
    const ym = toIso(view.year, month, 1).slice(0, 7);
    return inRange(ym, min?.slice(0, 7), max?.slice(0, 7));
  };
  const go = (step: number) => setView((v) => addMonths(v.year, v.month, step));

  return (
    <PickerShell
      field={props}
      value={value}
      text={selected ? formatThaiDate(selected) : ""}
      placeholder={t("datePlaceholder")}
      icon={<CalendarDays />}
      panelLabel={t("calendar")}
      open={open}
      onOpenChange={onOpenChange}
      onOpenFocus={(panel) => panel.querySelector<HTMLElement>("[data-option][tabindex='0']")?.focus()}
    >
      <div className="grid w-[308px] gap-2">
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" aria-label={t("previousMonth")} disabled={!!min && monthStart <= min} onClick={() => go(-1)}>
            <ChevronLeft />
          </Button>
          <Select value={String(view.month)} onValueChange={(m) => show(view.year, +m)}>
            <SelectTrigger aria-label={t("month")} className="h-11 min-w-0 flex-1 px-2.5 text-label font-semibold data-[size=default]:h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72">
              {MONTHS.map((name, i) => (
                <SelectItem key={name} value={String(i + 1)} disabled={!monthAllowed(i + 1)} className="min-h-11">
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={String(view.year)} onValueChange={(y) => show(+y, view.month)}>
            <SelectTrigger aria-label={t("year")} className="w-[5.5rem] shrink-0 px-2.5 text-label font-semibold tabular-nums data-[size=default]:h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72">
              {yearOptions(today, view.year, min, max).map((y) => (
                <SelectItem key={y} value={String(y)} className="min-h-11 tabular-nums">
                  {buddhistYear(y)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" aria-label={t("nextMonth")} disabled={!!max && monthEnd >= max} onClick={() => go(1)}>
            <ChevronRight />
          </Button>
        </div>

        <div aria-hidden className="grid grid-cols-7 text-center text-help text-muted-foreground">
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="py-1">
              {w}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7" onKeyDown={(e) => moveFocus(e, 7)}>
          {days.map((day, i) => (
            <button
              key={day}
              type="button"
              data-option
              tabIndex={day === tabDay ? 0 : -1}
              style={i === 0 ? { gridColumnStart: blank + 1 } : undefined}
              disabled={!inRange(day, min, max)}
              aria-label={formatThaiDate(day, { day: "numeric", month: "long", year: "numeric" })}
              aria-pressed={day === selected}
              aria-current={day === today ? "date" : undefined}
              onClick={() => pick(day)}
              className={cn(
                "size-11 rounded-full text-meta tabular-nums outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:pointer-events-none disabled:text-subtle-foreground disabled:opacity-50",
                day === today && "font-semibold text-primary ring-1 ring-primary ring-inset",
                day === selected && "bg-primary font-semibold text-primary-foreground hover:bg-primary-press",
              )}
            >
              {i + 1}
            </button>
          ))}
        </div>

        <div className="flex justify-between border-t pt-2">
          {props.required || props["aria-required"] || !selected ? (
            <span />
          ) : (
            <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={() => pick("")}>
              {t("clear")}
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" className="min-h-11 text-primary" disabled={!inRange(today, min, max)} onClick={() => pick(today)}>
            {t("today")}
          </Button>
        </div>
      </div>
    </PickerShell>
  );
}
