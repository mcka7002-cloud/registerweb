"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { addDays, ageFits, ageOn, weekStart, type ClassType } from "@registerweb/domain";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusPill } from "@/components/ui/status-pill";
import { useRunAction } from "@/features/admin/use-run-action";
import { classTypesText, sessionKind } from "@/lib/class-label";
import { cn, formatThaiDate } from "@/lib/utils";
import { bookSessions } from "../actions";
import type { SessionOption, StudentBooking } from "../queries";

export interface BookablePackage {
  id: string;
  branch_id: string;
  name: string;
  /** null = unlimited, which may also take several classes a day */
  remaining: number | null;
  class_types: ClassType[];
  weekly_limit: number | null;
  /** An older package of the same class type must be used first. */
  waiting: boolean;
}

/**
 * Figma D3c: classes the package can book, week by week, with how many are booked in each. The rules shown here (class type,
 * week, day, older package first) are checked again by `book_sessions`; age is only a mark, staff may cross age groups.
 */
export function BookSessionsDialog({
  studentId,
  birthDate,
  today,
  packages,
  sessionsByBranch,
  bookings,
}: {
  studentId: string;
  birthDate: string;
  today: string;
  /** The package in use first. */
  packages: BookablePackage[];
  sessionsByBranch: Record<string, SessionOption[]>;
  /** From Monday of this week on. */
  bookings: StudentBooking[];
}) {
  const t = useTranslations("booking");
  const tc = useTranslations();
  const [open, setOpen] = useState(false);
  const [packageId, setPackageId] = useState(packages[0]?.id ?? "");
  const [selected, setSelected] = useState<string[]>([]);
  const { pending, run } = useRunAction();

  const pkg = packages.find((p) => p.id === packageId);
  const age = ageOn(birthDate, today);
  const bookedIds = new Set(bookings.map((b) => b.class_session_id));
  const sessions = pkg ? (sessionsByBranch[pkg.branch_id] ?? []).filter((s) => pkg.class_types.includes(s.class_type)) : [];
  const weeks = [...new Set(sessions.map((s) => weekStart(s.class_date)))];

  /** Classes of this package in that week: already booked (make-ups do not count) and picked now. */
  function usedInWeek(week: string) {
    const booked = bookings.filter((b) => b.student_package_id === packageId && !b.is_makeup && weekStart(b.class_date) === week).length;
    return booked + sessions.filter((s) => selected.includes(s.id) && weekStart(s.class_date) === week).length;
  }
  const dayTaken = (s: SessionOption) =>
    pkg?.remaining != null &&
    (bookings.some((b) => b.student_package_id === packageId && b.class_date === s.class_date) ||
      sessions.some((x) => x.id !== s.id && selected.includes(x.id) && x.class_date === s.class_date));

  function onOpenChange(next: boolean) {
    if (next) {
      setPackageId((id) => (packages.some((p) => p.id === id) ? id : (packages[0]?.id ?? "")));
      setSelected([]);
    }
    setOpen(next);
  }

  function toggle(id: string, on: boolean) {
    setSelected((s) => (on ? [...s, id] : s.filter((x) => x !== id)));
  }

  function submit() {
    if (!pkg || selected.length === 0) return;
    run(
      () => bookSessions({ student_id: studentId, package_id: pkg.id, session_ids: selected }),
      (d) => {
        toast.success(t("booked", { count: d.booked }));
        setOpen(false);
      },
    );
  }

  const rules = pkg
    ? [
        pkg.weekly_limit ? t("weekRule", { count: pkg.weekly_limit }) : null,
        pkg.remaining != null ? t("dayRule") : null,
        t("onlyTypes", { types: classTypesText(tc, pkg.class_types) }),
      ].filter(Boolean)
    : [];
  const shortDay = (d: string) => formatThaiDate(d, { day: "numeric", month: "short" });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          {t("book")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] grid-rows-[auto_auto_minmax(0,1fr)_auto] sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{t("bookTitle")}</DialogTitle>
          <DialogDescription>{t("bookHint")}</DialogDescription>
        </DialogHeader>
        {packages.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noPackages")}</p>
        ) : (
          <>
            <div className="grid gap-2">
              <Label>{t("pickPackage")}</Label>
              <Select
                value={packageId}
                onValueChange={(v) => {
                  setPackageId(v);
                  setSelected([]);
                }}
              >
                <SelectTrigger className="w-full" aria-label={t("pickPackage")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {packages.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} · {p.waiting ? tc("package.waiting") : p.remaining == null ? t("unlimited") : t("remaining", { count: p.remaining })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-meta text-muted-foreground">{rules.join(" · ")}</p>
              {pkg?.waiting ? (
                <p className="rounded-md bg-warning px-4 py-3 text-meta text-warning-foreground">{t("waitingNote")}</p>
              ) : null}
            </div>
            <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-2">
              <Label>
                {t("sessions")} · {t("selected", { count: selected.length })}
              </Label>
              {sessions.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noSessions")}</p>
              ) : (
                <div className="grid max-h-[45vh] content-start gap-3 overflow-y-auto rounded-2xl border p-2">
                  {weeks.map((week) => {
                    const used = usedInWeek(week);
                    const full = pkg?.weekly_limit != null && used >= pkg.weekly_limit;
                    return (
                      <section key={week} aria-label={t("weekOf", { from: shortDay(week), to: shortDay(addDays(week, 6)) })}>
                        <p className="flex items-center gap-2 px-3 py-1 text-meta text-muted-foreground">
                          <span className="flex-1 font-semibold">{t("weekOf", { from: shortDay(week), to: shortDay(addDays(week, 6)) })}</span>
                          <span className={cn("tabular-nums", full && "font-semibold text-warning-foreground")}>
                            {pkg?.weekly_limit != null ? t("weekCount", { count: used, limit: pkg.weekly_limit }) : t("weekUnlimited", { count: used })}
                          </span>
                        </p>
                        <ul className="grid gap-1">
                          {sessions
                            .filter((s) => weekStart(s.class_date) === week)
                            .map((s) => {
                              const taken = bookedIds.has(s.id);
                              const on = selected.includes(s.id);
                              const blocked = !taken && !on && (full || dayTaken(s));
                              return (
                                <li key={s.id}>
                                  <label
                                    className={cn(
                                      "flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 rounded-xl px-3 py-1.5 text-label",
                                      taken || blocked ? "text-muted-foreground" : "cursor-pointer hover:bg-muted has-[:checked]:bg-muted",
                                    )}
                                  >
                                    <input
                                      type="checkbox"
                                      className="size-4 accent-primary"
                                      disabled={taken || blocked}
                                      checked={taken || on}
                                      onChange={(e) => toggle(s.id, e.target.checked)}
                                    />
                                    <span className="whitespace-nowrap">
                                      {formatThaiDate(s.class_date, { weekday: "short", day: "numeric", month: "short" })}{" "}
                                      <span className="tabular-nums">
                                        {s.starts_at.slice(0, 5)}–{s.ends_at.slice(0, 5)}
                                      </span>
                                    </span>
                                    <span className="flex-1 text-meta text-muted-foreground">{sessionKind(tc, s)}</span>
                                    {taken ? (
                                      <StatusPill tone="ok">{t("alreadyBooked")}</StatusPill>
                                    ) : ageFits(age, s.age_min, s.age_max) ? null : (
                                      <StatusPill tone="gold">{t("outOfAge")}</StatusPill>
                                    )}
                                  </label>
                                </li>
                              );
                            })}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            {tc("actions.cancel")}
          </Button>
          <Button type="button" disabled={pending || !pkg || selected.length === 0} onClick={submit}>
            {t("submit", { count: selected.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
