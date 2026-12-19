"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { usePendingNav } from "@/components/pending-nav";
import { StickyActionBar } from "@/components/sticky-action-bar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusPill } from "@/components/ui/status-pill";
import { formatClassDay } from "@/features/portal/format";
import { InlineNote } from "@/features/portal/components/screen-parts";
import { ageGroupText, timeRange, weekdaysText } from "@/lib/class-label";
import { cn } from "@/lib/utils";
import type { RegularOption } from "../queries";
import { firstDayOptions } from "../regular";
import { BarSummary, TickBox } from "./portal-parts";

/**
 * M9 step 1 (Figma 344:2144): pick exactly `daysToPick` weekly classes that do not overlap, then the first day (dates
 * on those weekdays between `firstFrom` and `firstTo`, without holidays). "ถัดไป" writes the choice to the URL; step 2
 * (M9b) previews it with `choose_regular_classes(…, false)`, which checks every rule again.
 */
export function PickDaysForm({
  packageId,
  childName,
  branchName,
  daysToPick,
  sessions,
  durationDays,
  age,
  firstFrom,
  firstTo,
  schedules,
  holidays,
  initialDays,
  initialFirst,
}: {
  packageId: string;
  /** nickname, for "ตรงกับอายุของภูมิ" */
  childName: string;
  branchName: string | null;
  daysToPick: number;
  /** sessions the package still has, for "จนครบ 8 ครั้ง" */
  sessions: number;
  durationDays: number;
  age: number;
  firstFrom: string;
  firstTo: string;
  schedules: RegularOption[];
  holidays: string[];
  initialDays: string[];
  initialFirst: string | null;
}) {
  const t = useTranslations("booking.pick");
  const tc = useTranslations();
  const { navigate } = usePendingNav();
  const [picked, setPicked] = useState<string[]>(() => initialDays.filter((id) => schedules.some((s) => s.id === id)).slice(0, daysToPick));
  const [first, setFirst] = useState<string | null>(initialFirst);

  const pickedRows = schedules.filter((s) => picked.includes(s.id));
  const complete = picked.length === daysToPick;
  const options = complete
    ? firstDayOptions(
        firstFrom,
        firstTo,
        pickedRows.map((s) => s.weekday),
        holidays,
      )
    : [];
  const firstDay = first && options.includes(first) ? first : (options[0] ?? null);

  function toggle(id: string) {
    setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  }

  function next() {
    if (!complete || !firstDay) return;
    navigate(`/portal/schedule/${packageId}?step=2&days=${picked.join(",")}&first=${firstDay}`);
  }

  return (
    <>
      <section className="grid gap-2.5" aria-labelledby="pick-days-title">
        <div className="grid gap-1.5">
          <h2 id="pick-days-title" className="text-[1.25rem] leading-[1.35]">
            {t("daysTitle", { count: daysToPick })}
          </h2>
          <p className="text-meta text-muted-foreground">{t("daysHint", { sessions })}</p>
        </div>
        <ul className="grid gap-2.5">
          {schedules.map((s) => {
            const on = picked.includes(s.id);
            const disabled =
              !on &&
              (picked.length >= daysToPick ||
                pickedRows.some((p) => p.weekday === s.weekday && p.starts_at < s.ends_at && s.starts_at < p.ends_at));
            const sub = [tc(`classType.${s.class_type}`), ageGroupText(tc, s.age_min, s.age_max), branchName].filter(Boolean).join(" · ");
            return (
              <li key={s.id}>
                <label
                  className={cn(
                    "flex items-center gap-3.5 rounded-2xl bg-card transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                    on ? "border-2 border-foreground p-[15px]" : "border p-4",
                    disabled ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer hover:bg-muted/50",
                  )}
                >
                  <input type="checkbox" className="sr-only" checked={on} disabled={disabled} onChange={() => toggle(s.id)} />
                  <TickBox on={on} disabled={disabled} />
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-body font-semibold">
                        {t("slot", { days: weekdaysText(tc, [s.weekday]), time: timeRange(tc, s.starts_at, s.ends_at) })}
                      </span>
                      {!s.age_fits && s.was_regular ? <StatusPill tone="neutral">{t("wasRegular")}</StatusPill> : null}
                    </span>
                    <span className="text-meta text-muted-foreground">{sub}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <InlineNote className="rounded-lg bg-muted px-4 py-3">{t("ageNote", { name: childName, age })}</InlineNote>
      </section>

      <div className="grid gap-2">
        <Label htmlFor="first-day">{t("firstDay")}</Label>
        <Select value={firstDay ?? ""} onValueChange={setFirst} disabled={!complete || options.length === 0}>
          <SelectTrigger id="first-day" className="w-full" aria-describedby="first-day-note">
            <SelectValue placeholder={t("firstDayPlaceholder")} />
          </SelectTrigger>
          <SelectContent position="popper" className="max-h-72">
            {options.map((d) => (
              <SelectItem key={d} value={d} className="min-h-11">
                {formatClassDay(d)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p id="first-day-note" className="text-meta text-muted-foreground">
          {complete ? t("durationNote", { days: durationDays }) : t("firstDayNeedsDays")}
        </p>
      </div>

      <StickyActionBar summary={<BarSummary label={t("picked")} value={t("pickedCount", { count: picked.length, total: daysToPick })} />}>
        <Button size="lg" disabled={!complete || !firstDay} onClick={next}>
          {t("next")}
        </Button>
      </StickyActionBar>
    </>
  );
}
