"use client";

import { useState } from "react";
import { Repeat } from "lucide-react";
import { useTranslations } from "next-intl";
import { StatusPill } from "@/components/ui/status-pill";
import { formatClassDay } from "@/features/portal/format";
import { timeRange } from "@/lib/class-label";
import { cn } from "@/lib/utils";
import { blockOf, canRepeat, repeatWeekly, seriesOf, unrepeatWeekly, type BookedSlot, type PackageWindow, type PickContext, type Slot } from "../pick";
import { BookingCalendar, type CalendarMark } from "./booking-calendar";
import { TickBox } from "./portal-parts";

export interface PickerSlot extends Slot {
  /** the database says it overlaps one of the student's bookings */
  clash?: boolean;
  full?: boolean;
  /** "เบสิค · 4–8 ปี" */
  kind: string;
  /** a mark that does not stop the pick, e.g. "อายุไม่ตรงช่วง" */
  note?: string;
}

const REASON = { clash: "clash", out_of_window: "outOfWindow", week_full: "weekFull", none_left: "noneLeft" } as const;

/**
 * The booking picker of M9c and D3c: what is left, the month calendar, and the classes of the tapped day, with
 * "ทำซ้ำทุกสัปดาห์" under a picked class. Picks are the caller's state; nothing is booked here.
 */
export function ClassPicker({
  today,
  slots,
  booked,
  left,
  weeklyLimit,
  bookedCount,
  window,
  holidays,
  picked,
  onChange,
}: {
  today: string;
  /** in date and time order */
  slots: PickerSlot[];
  booked: BookedSlot[];
  left: number | null;
  weeklyLimit: number | null;
  /** bookings the package already holds, for the summary line */
  bookedCount: number;
  window?: PackageWindow;
  holidays?: string[];
  picked: string[];
  onChange: (picked: string[]) => void;
}) {
  const t = useTranslations("booking.calendar");
  const tb = useTranslations("booking");
  const tc = useTranslations();
  const [day, setDay] = useState<string | null>(() => slots[0]?.class_date ?? null);
  const [skipped, setSkipped] = useState(0);
  const ctx: PickContext<PickerSlot> = { all: slots, picked, booked, left, weeklyLimit, window };

  const marks: Record<string, CalendarMark[]> = {};
  for (const s of slots) {
    const block = blockOf(s, ctx);
    const kind = block === "booked" ? "booked" : picked.includes(s.id) ? "picked" : block === null ? "open" : null;
    if (kind) (marks[s.class_date] ??= []).push({ kind, label: s.starts_at.slice(0, 5) });
  }

  function toggle(id: string) {
    setSkipped(0);
    onChange(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  }

  function repeat(id: string, on: boolean) {
    if (on) {
      const res = repeatWeekly(id, ctx);
      setSkipped(res.skipped);
      onChange(res.picked);
    } else {
      setSkipped(0);
      onChange(unrepeatWeekly(id, slots, picked));
    }
  }

  const rows = slots.filter((s) => s.class_date === day);
  const remaining = left === null ? null : Math.max(0, left - picked.length);

  return (
    <div className="grid gap-4">
      <div className="grid rounded-lg bg-muted px-4 py-3" aria-live="polite">
        {remaining === null ? null : remaining === 0 ? (
          <p className="font-heading text-[1.375rem] leading-[1.35] font-medium">{t("done")}</p>
        ) : (
          <>
            <p className="text-meta text-muted-foreground">{t("left")}</p>
            <p className="font-heading text-[1.375rem] leading-[1.35] font-medium tabular-nums">{t("leftCount", { count: remaining })}</p>
          </>
        )}
        <p className="text-meta text-muted-foreground">{t("summary", { booked: bookedCount, picked: picked.length })}</p>
      </div>

      <BookingCalendar today={today} marks={marks} holidays={holidays} selected={day} onSelect={setDay} />

      {day ? (
        <section className="grid gap-2" aria-label={formatClassDay(day)} aria-live="polite">
          <h3 className="text-body font-semibold">{formatClassDay(day)}</h3>
          {rows.length === 0 ? <p className="text-meta text-muted-foreground">{t("noClass")}</p> : null}
          <ul className="grid gap-2">
            {rows.map((s) => {
              const block = blockOf(s, ctx);
              const on = picked.includes(s.id);
              const time = timeRange(tc, s.starts_at, s.ends_at);
              const series = seriesOf(s.id, slots);
              const repeated = series.some((x) => x.id !== s.id && picked.includes(x.id));
              const disabled = block !== null;
              return (
                <li key={s.id} className={cn("rounded-2xl", on ? "border-2 border-foreground" : "border", block === "booked" && "bg-muted")}>
                  <label
                    className={cn(
                      "flex min-h-14 items-center gap-3 rounded-2xl px-3.5 py-2.5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                      disabled ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer hover:bg-muted/50",
                    )}
                  >
                    <input type="checkbox" className="sr-only" checked={on} disabled={disabled} onChange={() => toggle(s.id)} />
                    {block === "booked" ? null : <TickBox on={on} disabled={disabled} />}
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="text-body font-semibold tabular-nums">{time}</span>
                      <span className="text-meta text-muted-foreground">
                        {[s.kind, block && block !== "booked" ? t(REASON[block]) : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    {block === "booked" ? <StatusPill tone="ok">{t("booked")}</StatusPill> : null}
                    {block !== "booked" && s.full ? <StatusPill tone="warn">{t("full")}</StatusPill> : null}
                    {s.note ? <StatusPill tone="gold">{s.note}</StatusPill> : null}
                  </label>
                  {on && canRepeat(s.id, ctx) ? (
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t px-3.5 text-meta">
                      <Repeat className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 flex-1">{t("repeatFor", { time })}</span>
                      <input type="checkbox" className="size-5 accent-primary" checked={repeated} onChange={(e) => repeat(s.id, e.target.checked)} />
                    </label>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {skipped > 0 ? <p className="text-meta text-warning-foreground">{t("skipped", { count: skipped })}</p> : null}
          {weeklyLimit ? <p className="text-meta text-muted-foreground">{tb("weekRule", { count: weeklyLimit })}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
