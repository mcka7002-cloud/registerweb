"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { TimeField } from "@/components/ui/time-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addSchedule, setScheduleActive } from "../actions";
import { useRunAction } from "../use-run-action";
import { agesWrong, kindForm, kindInput, ScheduleKindFields } from "./schedule-kind-fields";
import { DIALOG_CLASS, DIALOG_TITLE_CLASS } from "./template-dialog";

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

export function ToggleScheduleButton({ id, isActive }: { id: string; isActive: boolean }) {
  const t = useTranslations("admin.schedule");
  const { pending, run } = useRunAction();
  return (
    <Button
      variant="outline"
      size="lg"
      disabled={pending}
      onClick={() =>
        run(
          () => setScheduleActive(id, !isActive),
          (d) => {
            if (isActive) toast.success(d.kept > 0 ? t("disabledKept", { count: d.kept }) : t("disabled"));
            else toast.success(t("added", { count: d.created }));
          },
        )
      }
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
      (d) => {
        toast.success(t("added", { count: d.created }));
        setOpen(false);
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg">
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
              <TimeField id="s-start" required value={startsAt} onValueChange={setStartsAt} />
            </Field>
            <Field label={t("endsAt")} htmlFor="s-end">
              <TimeField id="s-end" required value={endsAt} onValueChange={setEndsAt} />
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
