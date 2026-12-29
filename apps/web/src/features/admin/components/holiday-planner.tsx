"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn, formatThaiDate } from "@/lib/utils";
import { addHolidays, previewHolidays, removeHoliday, type HolidayEffect } from "../actions";
import type { HolidayRow } from "../queries";
import { useRunAction } from "../use-run-action";
import { DIALOG_CLASS, DIALOG_TITLE_CLASS } from "./template-dialog";

const ALL = "all";
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
/** Monday-first position of the 1st of a month. */
const offset = (y: number, m: number) => (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
const length = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

export function HolidayPlanner({
  branches,
  holidays,
  today,
}: {
  branches: { id: string; code: string; name: string }[];
  holidays: HolidayRow[];
  today: string;
}) {
  const t = useTranslations("admin.holidays");
  const tc = useTranslations();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(String(thisYear));
  const [branch, setBranch] = useState(ALL);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [effect, setEffect] = useState<(HolidayEffect & { days: number; children: number }) | null>(null);
  const { pending, run } = useRunAction();

  const branchId = branch === ALL ? null : branch;
  const branchName = (id: string | null) => (id === null ? t("allBranches") : (branches.find((b) => b.id === id)?.name ?? ""));
  /** Days already off for the chosen scope: a school-wide holiday covers every branch. */
  const taken = new Set(holidays.filter((h) => h.branch_id === null || h.branch_id === branchId).map((h) => h.holiday_date));
  const marked = new Set(holidays.map((h) => h.holiday_date));
  const upcoming = holidays.filter((h) => h.holiday_date >= today);
  const input = { dates: picked, branch_id: branchId, name };
  const toggle = (d: string) => setPicked((list) => (list.includes(d) ? list.filter((x) => x !== d) : [...list, d].sort()));
  const month = (m: number) => formatThaiDate(iso(Number(year), m, 1), { month: "long" });

  function confirm() {
    run(
      () => addHolidays(input),
      (d) => {
        toast.success(t("added", { days: d.added, classes: d.classes, rights: d.rights }));
        if (d.no_account.length > 0) toast.warning(t("noAccount", { names: d.no_account.join(", ") }), { duration: 15000 });
        setEffect(null);
        setPicked([]);
        setName("");
      },
    );
  }

  function remove(h: HolidayRow) {
    if (!window.confirm(t("removeConfirm", { date: formatThaiDate(h.holiday_date) }))) return;
    run(
      () => removeHoliday(h.id),
      (d) => {
        toast.success(t("removed", { count: d.restored }));
        for (const [key, names] of [["notRestored", d.not_restored], ["rightLeft", d.right_left], ["kept", d.kept]] as const) {
          if (names.length > 0) toast.warning(t(key, { names: names.join(", ") }), { duration: 15000 });
        }
      },
    );
  }

  return (
    <div className="grid gap-6">
      <section className="grid gap-4 rounded-2xl border bg-card p-4 md:grid-cols-[1fr_1fr_auto] md:items-end md:p-6">
        <Field label={t("scope")} htmlFor="h-branch">
          <Select value={branch} onValueChange={(v) => { setBranch(v); setPicked([]); }}>
            <SelectTrigger id="h-branch" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("allBranches")}</SelectItem>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.code} · {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t("name")} htmlFor="h-name">
          <Input id="h-name" value={name} maxLength={100} placeholder={t("namePlaceholder")} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Button
          size="lg"
          disabled={pending || picked.length === 0}
          onClick={() => run(() => previewHolidays(input), setEffect)}
        >
          {t("preview", { count: picked.length })}
        </Button>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          aria-label={t("year")}
          value={year}
          onValueChange={setYear}
          options={[thisYear, thisYear + 1].map((y) => ({ value: String(y), label: formatThaiDate(`${y}-01-01`, { year: "numeric" }) }))}
        />
        <p className="text-help text-muted-foreground">{t("hint")}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {Array.from({ length: 12 }, (_, m) => m)
          .filter((m) => iso(Number(year), m, length(Number(year), m)) >= today)
          .map((m) => (
          <section key={m} aria-label={month(m)} className="rounded-2xl border bg-card p-3">
            <p className="px-1 pb-2 text-label font-semibold">{month(m)}</p>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <span key={d} className="text-help text-muted-foreground">
                  {t(`short.${d}`)}
                </span>
              ))}
              {Array.from({ length: offset(Number(year), m) }, (_, i) => (
                <span key={`e${i}`} />
              ))}
              {Array.from({ length: length(Number(year), m) }, (_, i) => {
                const date = iso(Number(year), m, i + 1);
                const chosen = picked.includes(date);
                return (
                  <button
                    key={date}
                    type="button"
                    disabled={date < today || taken.has(date)}
                    aria-pressed={chosen}
                    aria-label={formatThaiDate(date) + (marked.has(date) ? ` ${t("isHoliday")}` : "")}
                    onClick={() => toggle(date)}
                    className={cn(
                      "min-h-11 rounded-md text-label tabular-nums focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
                      chosen ? "bg-primary font-semibold text-primary-foreground" : "enabled:hover:bg-muted",
                      marked.has(date) && !chosen && "bg-gold-soft font-semibold text-gold-foreground",
                      date < today && "opacity-35",
                    )}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <section className="rounded-2xl border bg-card p-4 md:p-6">
        <h2 className="text-label font-semibold">{t("upcoming", { count: upcoming.length })}</h2>
        {upcoming.length === 0 ? (
          <p className="mt-2 text-meta text-muted-foreground">{t("none")}</p>
        ) : (
          <ul className="mt-2 grid gap-2">
            {upcoming.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-3 border-t pt-2">
                <p className="flex-1 text-label">
                  {formatThaiDate(h.holiday_date)} · {h.name ?? t("noName")} · {branchName(h.branch_id)}
                </p>
                <Button variant="outline" size="lg" disabled={pending} onClick={() => remove(h)}>
                  {t("remove")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog open={effect !== null} onOpenChange={(open) => !open && setEffect(null)}>
        <DialogContent className={DIALOG_CLASS}>
          <DialogHeader>
            <DialogTitle className={DIALOG_TITLE_CLASS}>{t("confirmTitle", { count: effect?.days ?? 0 })}</DialogTitle>
          </DialogHeader>
          {effect ? (
            <div className="grid gap-3 text-label">
              <p>{picked.map((d) => formatThaiDate(d, { day: "numeric", month: "short" })).join(", ")} · {branchName(branchId)}</p>
              <p className="rounded-md bg-warning px-4 py-3 text-meta text-warning-foreground">
                {t("effect", { classes: effect.classes, children: effect.children, bookings: effect.bookings, rights: effect.rights })}
              </p>
              {effect.trials.length > 0 ? (
                <div className="grid gap-1">
                  <p className="font-semibold">{t("trials")}</p>
                  <ul>
                    {effect.trials.map((x, i) => (
                      <li key={i}>
                        {x.name} · {formatThaiDate(x.date)} · {x.branch}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
          <DialogFooter className="gap-3">
            <Button type="button" variant="secondary" size="lg" onClick={() => setEffect(null)}>
              {tc("actions.cancel")}
            </Button>
            <Button size="lg" disabled={pending} onClick={confirm}>
              {t("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
