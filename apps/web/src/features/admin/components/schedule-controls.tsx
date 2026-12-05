"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addSchedule, generateSessions, setScheduleActive, updateScheduleKind } from "../actions";
import type { ScheduleRow } from "../queries";
import { useRunAction } from "../use-run-action";
import { agesWrong, kindForm, kindInput, ScheduleKindFields } from "./schedule-kind-fields";
import { DIALOG_CLASS, DIALOG_TITLE_CLASS } from "./template-dialog";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

/** The page's main action (Primary): create class sessions for the next 4 weeks. */
export function GenerateSessionsButton({ branchId }: { branchId: string }) {
  const t = useTranslations("admin.schedule");
  const { pending, run } = useRunAction();
  return (
    <Button
      size="lg"
      disabled={pending}
      onClick={() => run(() => generateSessions(branchId), (d) => toast.success(t("generated", { count: d.created })))}
    >
      {t("generate")}
    </Button>
  );
}

export function ToggleScheduleButton({ id, isActive }: { id: string; isActive: boolean }) {
  const t = useTranslations("admin.schedule");
  const { pending, run } = useRunAction();
  return (
    <Button
      variant={isActive ? "ghost" : "outline"}
      size="sm"
      className={isActive ? "text-muted-foreground" : undefined}
      disabled={pending}
      onClick={() => run(() => setScheduleActive(id, !isActive))}
    >
      {isActive ? t("disable") : t("enable")}
    </Button>
  );
}

export function AddScheduleDialog({ branchId }: { branchId: string }) {
  const t = useTranslations("admin.schedule");
  const tc = useTranslations();
  const [open, setOpen] = useState(false);
  const [weekday, setWeekday] = useState("1");
  const [startsAt, setStartsAt] = useState("17:00");
  const [endsAt, setEndsAt] = useState("18:00");
  const [kind, setKind] = useState(kindForm());
  const { pending, run } = useRunAction();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () =>
        addSchedule({
          branch_id: branchId,
          weekday: Number(weekday),
          starts_at: startsAt.slice(0, 5),
          ends_at: endsAt.slice(0, 5),
          ...kindInput(kind),
        }),
      () => {
        toast.success(tc("status.saved"));
        setOpen(false);
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          {t("add")}
        </Button>
      </DialogTrigger>
      <DialogContent className={DIALOG_CLASS}>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle className={DIALOG_TITLE_CLASS}>{t("addTitle")}</DialogTitle>
          </DialogHeader>
          <Field label={t("weekday")} htmlFor="s-weekday">
            <Select value={weekday} onValueChange={setWeekday}>
              <SelectTrigger id="s-weekday" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WEEKDAYS.map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {t(`days.${d}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field label={t("startsAt")} htmlFor="s-start">
              <Input id="s-start" type="time" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            </Field>
            <Field label={t("endsAt")} htmlFor="s-end">
              <Input id="s-end" type="time" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </Field>
          </div>
          <ScheduleKindFields value={kind} onChange={setKind} />
          <DialogFooter className="gap-3">
            <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)}>
              {tc("actions.cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending || agesWrong(kind)}>
              {tc("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Change what a weekly class is (type, ages, size); its day and time stay, because booked classes hang on them. */
export function EditScheduleDialog({ schedule }: { schedule: ScheduleRow }) {
  const t = useTranslations("admin.schedule");
  const tc = useTranslations();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(kindForm(schedule));
  const { pending, run } = useRunAction();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => updateScheduleKind({ id: schedule.id, ...kindInput(kind) }),
      () => {
        toast.success(tc("status.saved"));
        setOpen(false);
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setKind(kindForm(schedule));
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-muted-foreground">
          {t("edit")}
        </Button>
      </DialogTrigger>
      <DialogContent className={DIALOG_CLASS}>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle className={DIALOG_TITLE_CLASS}>
              {t("editTitle", {
                day: t(`days.${schedule.weekday}`),
                time: `${schedule.starts_at.slice(0, 5)}–${schedule.ends_at.slice(0, 5)}`,
              })}
            </DialogTitle>
          </DialogHeader>
          <ScheduleKindFields value={kind} onChange={setKind} />
          <p className="rounded-md bg-warning px-4 py-3 text-meta text-warning-foreground">{t("followHint")}</p>
          <DialogFooter className="gap-3">
            <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)}>
              {tc("actions.cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending || agesWrong(kind)}>
              {tc("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
