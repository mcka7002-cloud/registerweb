"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { DateField } from "@/components/ui/date-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusPill } from "@/components/ui/status-pill";
import { useRunAction } from "@/features/admin/use-run-action";
import { weekdayOf } from "@/features/portal/calendar";
import { formatClassDayShort } from "@/features/portal/format";
import { ageGroupText, timeRange, weekdaysText } from "@/lib/class-label";
import { cn, errorKey } from "@/lib/utils";
import { changeRegularClasses, type RegularChange } from "../actions";
import { BookingCalendar, type CalendarMark } from "./booking-calendar";
import type { RegularOptions } from "../queries";
import { firstFull } from "../regular";
import { TickBox } from "./portal-parts";

export interface ChangeRegularPackage {
  id: string;
  /** "แพ็กเกจเบสิค 8 ครั้ง / 30 วัน · เหลือ 4 ครั้ง" */
  label: string;
  /** "เบสิค" for the hint */
  types: string;
  /** the regular schedules now ("คาบเดิม") */
  current: string[];
  /** the default "from": the first class still booked, else today */
  from: string;
  lastDay: string | null;
  options: RegularOptions | null;
}

/**
 * D3f "เปลี่ยนคาบประจำ" (Figma 344:2940): pick the package's weekly classes (pills คาบเดิม / เต็มแล้ว N คน / อายุไม่ตรงช่วง;
 * staff may cross age groups, answer 74) and the day the change starts. Each complete choice asks
 * `change_regular_classes(…, false)` for the preview line; "บันทึกคาบประจำ" commits it with `true`.
 */
export function ChangeRegularDialog({
  studentId,
  studentName,
  today,
  packages,
  bookedMost,
}: {
  studentId: string;
  studentName: string;
  today: string;
  packages: ChangeRegularPackage[];
  bookedMost: Record<string, number>;
}) {
  const t = useTranslations("booking.regular");
  const tc = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [packageId, setPackageId] = useState(packages[0]?.id ?? "");
  const pkg = packages.find((p) => p.id === packageId) ?? packages[0];
  const [picked, setPicked] = useState<string[]>(pkg?.current ?? []);
  const [from, setFrom] = useState(pkg?.from ?? today);
  const [preview, setPreview] = useState<{ ok: true; data: RegularChange } | { ok: false; code: string } | null>(null);
  const [checking, startCheck] = useTransition();
  const { pending, run } = useRunAction();
  const ask = useRef(0);

  const opts = pkg?.options ?? null;
  const schedules = opts?.schedules ?? [];
  const days = opts?.days_to_pick ?? 0;
  const pickedRows = schedules.filter((s) => picked.includes(s.id));
  type Row = (typeof schedules)[number];
  const clash = (a: Row, b: Row) => a.id !== b.id && a.weekday === b.weekday && a.starts_at < b.ends_at && b.starts_at < a.ends_at;
  const isComplete = (p: ChangeRegularPackage | undefined, ids: string[], day: string) => {
    const rows = (p?.options?.schedules ?? []).filter((s) => ids.includes(s.id));
    const need = p?.options?.days_to_pick ?? 0;
    return need > 0 && rows.length === need && !rows.some((a) => rows.some((b) => clash(a, b))) && day >= today;
  };
  const complete = isComplete(pkg, picked, from);

  /** Sets the choice and, when it is complete, asks the database for the preview line (the latest answer wins). */
  function choose(p: ChangeRegularPackage | undefined, ids: string[], day: string) {
    setPicked(ids);
    setFrom(day);
    const n = ++ask.current;
    if (!p || !isComplete(p, ids, day)) {
      setPreview(null);
      return;
    }
    startCheck(async () => {
      const res = await changeRegularClasses({ student_id: studentId, package_id: p.id, schedule_ids: ids, from: day, commit: false });
      if (n === ask.current) setPreview(res);
    });
  }

  function reset(p: ChangeRegularPackage | undefined) {
    choose(p, p?.current ?? [], p?.from ?? today);
  }

  function save() {
    if (!pkg || !complete) return;
    run(
      () => changeRegularClasses({ student_id: studentId, package_id: pkg.id, schedule_ids: picked, from, commit: true }),
      () => {
        toast.success(t("saved"));
        setOpen(false);
        router.refresh();
      },
    );
  }

  function planMarks(d: RegularChange) {
    const marks: Record<string, CalendarMark[]> = {};
    for (const x of d.dates) (marks[x.date] ??= []).push({ kind: "picked", label: x.starts_at.slice(0, 5) });
    return marks;
  }

  function line(d: RegularChange): string {
    const newDays = weekdaysText(
      tc,
      pickedRows.map((s) => s.weekday),
    );
    if (d.dates.length === 0) return [t("nothing"), t("parentSees")].join(" · ");
    const last = d.dates[d.dates.length - 1].date;
    const parts =
      d.cancelled > 0
        ? [
            t("moveLine", { date: formatClassDayShort(from), count: d.cancelled, days: newDays }),
            d.dates.length !== d.cancelled ? t("newCount", { count: d.dates.length, date: formatClassDayShort(last) }) : null,
          ]
        : [t("bookLine", { days: newDays, count: d.dates.length, date: formatClassDayShort(d.dates[0].date) })];
    const full = firstFull(d.dates);
    if (full) {
      parts.push(
        t("fullLine", { day: tc(`weekday.${weekdayOf(full.date)}`), count: full.booked_count, name: studentName, next: full.booked_count + 1 }),
      );
    }
    if (d.rights > 0) parts.push(t("rightsLine", { count: d.rights }));
    if (d.short_by > d.rights) parts.push(t("shortLine", { count: d.short_by - d.rights }));
    parts.push(t("parentSees"));
    return parts.filter(Boolean).join(" · ");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset(pkg);
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-11">
          {t("change")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{t("dialogTitle", { name: studentName })}</DialogTitle>
          <DialogDescription className="sr-only">{t("hint", { count: days, types: pkg?.types ?? "" })}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          {packages.length > 1 ? (
            <>
              <Label htmlFor="regular-package">{t("package")}</Label>
              <Select
                value={packageId}
                onValueChange={(v) => {
                  setPackageId(v);
                  reset(packages.find((p) => p.id === v));
                }}
              >
                <SelectTrigger id="regular-package" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {packages.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          ) : (
            <>
              <p className="text-label font-semibold">{t("package")}</p>
              <p className="flex min-h-12 items-center rounded-md border bg-card px-3.5 py-2 text-body">{pkg?.label}</p>
            </>
          )}
          <p className="text-meta text-muted-foreground">{t("hint", { count: days, types: pkg?.types ?? "" })}</p>
        </div>

        {schedules.length === 0 ? (
          <p className="text-label text-muted-foreground">{t("noSchedules")}</p>
        ) : (
          <fieldset className="grid gap-1">
            <legend className="sr-only">{t("schedules")}</legend>
            {schedules.map((s) => {
              const on = picked.includes(s.id);
              const disabled = !on && (picked.length >= days || pickedRows.some((p) => clash(p, s)));
              const seats = bookedMost[s.id] ?? 0;
              const full = s.capacity !== null && seats >= s.capacity;
              return (
                <label
                  key={s.id}
                  className={cn(
                    "flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-1 py-1.5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                    disabled ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer hover:bg-muted",
                  )}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    disabled={disabled}
                    onChange={() => choose(pkg, on ? picked.filter((x) => x !== s.id) : [...picked, s.id], from)}
                  />
                  <TickBox on={on} disabled={disabled} />
                  <span className="text-label font-semibold whitespace-nowrap">
                    {weekdaysText(tc, [s.weekday])} · {timeRange(tc, s.starts_at, s.ends_at)}
                  </span>
                  <span className="text-meta text-muted-foreground">
                    {tc(`classType.${s.class_type}`)} · {ageGroupText(tc, s.age_min, s.age_max)}
                  </span>
                  {pkg?.current.includes(s.id) ? <StatusPill tone="neutral">{t("current")}</StatusPill> : null}
                  {full ? <StatusPill tone="warn">{t("full", { count: seats })}</StatusPill> : null}
                  {!s.age_fits ? <StatusPill tone="warn">{t("outOfAge")}</StatusPill> : null}
                </label>
              );
            })}
          </fieldset>
        )}

        <div className="grid gap-2">
          <Label htmlFor="regular-from">{t("from")}</Label>
          <DateField
            id="regular-from"
            min={today}
            max={pkg?.lastDay ?? undefined}
            value={from}
            onValueChange={(v) => choose(pkg, picked, v)}
            className="sm:w-60"
          />
        </div>

        {complete ? (
          <p
            role="status"
            className={cn(
              "flex items-start gap-2.5 rounded-lg px-4 py-3 text-meta",
              preview && !preview.ok ? "border border-primary bg-primary-soft" : "bg-warning",
            )}
          >
            <CircleAlert className={cn("mt-0.5 size-5 shrink-0", preview && !preview.ok ? "text-primary" : "text-warning-foreground")} aria-hidden />
            <span className="min-w-0 flex-1">
              {checking || !preview ? t("previewing") : preview.ok ? line(preview.data) : tc(errorKey(preview.code))}
            </span>
          </p>
        ) : null}

        {complete && !checking && preview?.ok && preview.data.dates.length > 0 ? (
          <BookingCalendar key={`${picked.join()}-${from}`} today={today} marks={planMarks(preview.data)} />
        ) : null}

        <DialogFooter>
          <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)}>
            {tc("actions.cancel")}
          </Button>
          <Button type="button" size="lg" disabled={pending || checking || !complete || !preview?.ok} onClick={save}>
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
