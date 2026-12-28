"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { TimeField } from "@/components/ui/time-field";
import { overrideSession, revertSession, updateScheduleKind, type NotifyResult } from "../actions";
import type { DaySession, ScheduleRow } from "../queries";
import { useRunAction } from "../use-run-action";
import { ToggleScheduleButton } from "./schedule-controls";
import { agesWrong, kindForm, kindInput, ScheduleKindFields } from "./schedule-kind-fields";
import { DIALOG_CLASS, DIALOG_TITLE_CLASS } from "./template-dialog";

/**
 * One class of one day: change only this day (parents of booked children are told), or the weekly class it comes from.
 * `trigger` is the calendar card.
 */
export function SessionDialog({
  session,
  weekly,
  title,
  weeklyTitle,
  trigger,
}: {
  session: DaySession;
  /** null = a class with no weekly class behind it. */
  weekly: ScheduleRow | null;
  title: string;
  weeklyTitle: string | null;
  trigger: React.ReactNode;
}) {
  const t = useTranslations("admin.schedule");
  const tc = useTranslations();
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<"day" | "week">("day");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [kind, setKind] = useState(kindForm(session));
  const { pending, run } = useRunAction();
  const people = session.booked + session.trials;

  function reset(next: "day" | "week") {
    setScope(next);
    setStartsAt(session.starts_at.slice(0, 5));
    setEndsAt(session.ends_at.slice(0, 5));
    setKind(kindForm(next === "day" || !weekly ? session : weekly));
  }

  function told(result: NotifyResult) {
    toast.success(result.notified > 0 ? t("savedNotified", { count: result.notified }) : tc("status.saved"));
    if (result.no_account.length > 0) toast.warning(t("noAccount", { names: result.no_account.join(", ") }), { duration: 15000 });
    setOpen(false);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (scope === "day") {
      run(() => overrideSession({ id: session.id, starts_at: startsAt.slice(0, 5), ends_at: endsAt.slice(0, 5), ...kindInput(kind) }), told);
    } else if (weekly) {
      run(
        () => updateScheduleKind({ id: weekly.id, ...kindInput(kind) }),
        () => {
          toast.success(tc("status.saved"));
          setOpen(false);
        },
      );
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset("day");
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={DIALOG_CLASS}>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle className={DIALOG_TITLE_CLASS}>{title}</DialogTitle>
          </DialogHeader>
          {weekly ? (
            <Segmented
              fill
              aria-label={t("scope")}
              value={scope}
              onValueChange={reset}
              options={[
                { value: "day", label: t("scopeDay") },
                { value: "week", label: t("scopeWeek") },
              ]}
            />
          ) : null}
          {scope === "day" ? (
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <Field label={t("startsAt")} htmlFor="d-start">
                <TimeField id="d-start" required value={startsAt} onValueChange={setStartsAt} />
              </Field>
              <Field label={t("endsAt")} htmlFor="d-end">
                <TimeField id="d-end" required value={endsAt} onValueChange={setEndsAt} />
              </Field>
            </div>
          ) : (
            <p className="text-label font-semibold">{weeklyTitle}</p>
          )}
          <ScheduleKindFields value={kind} onChange={setKind} />
          {scope === "day" ? (
            people > 0 ? (
              <p className="rounded-md bg-warning px-4 py-3 text-meta text-warning-foreground">{t("willNotify", { count: people })}</p>
            ) : null
          ) : (
            <p className="rounded-md bg-warning px-4 py-3 text-meta text-warning-foreground">{t("followHint")}</p>
          )}
          {scope === "day" && session.is_override && weekly ? (
            <Button type="button" variant="outline" size="lg" disabled={pending} onClick={() => run(() => revertSession(session.id), told)}>
              {t("revert")}
            </Button>
          ) : null}
          {scope === "week" && weekly ? <ToggleScheduleButton id={weekly.id} isActive={weekly.is_active} /> : null}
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
