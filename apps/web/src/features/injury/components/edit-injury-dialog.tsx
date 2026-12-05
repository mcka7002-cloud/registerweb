"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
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
import { errorKey } from "@/lib/utils";
import { editInjury } from "../actions";
import { injuryFieldErrors, type InjuryField, type InjuryInput, type InjuryProblem } from "../format";
import { useFocusInvalid } from "../use-focus-invalid";
import { InjuryFieldsSection } from "./injury-fields";

/** D3e "แก้ไข" on an injury record: the same fields as T5 → `edit_injury`, which keeps the old values. Nothing to delete. */
export function EditInjuryDialog({ reportId, studentId, initial }: { reportId: string; studentId: string; initial: InjuryInput }) {
  const t = useTranslations("injury");
  const tr = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<InjuryInput>(initial);
  const [errors, setErrors] = useState<Partial<Record<InjuryField, InjuryProblem>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [refusals, setRefusals] = useState(0);
  const formRef = useFocusInvalid<HTMLFormElement>(refusals);

  function onOpenChange(next: boolean) {
    if (next) {
      setValues(initial);
      setErrors({});
      setFormError(null);
    }
    setOpen(next);
  }

  function change(patch: Partial<InjuryInput>) {
    setValues((v) => ({ ...v, ...patch }));
    setErrors({});
    setFormError(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    startTransition(async () => {
      const res = await editInjury({
        report_id: reportId,
        student_id: studentId,
        occurred_date: values.occurredDate,
        occurred_time: values.occurredTime,
        what_happened: values.whatHappened,
        care_given: values.careGiven,
        helpers: values.helpers,
        informed_date: values.informedDate,
        informed_time: values.informedTime,
      });
      if (res.ok) {
        toast.success(t("edit.saved"));
        setOpen(false);
        router.refresh();
        return;
      }
      const fieldErrors = injuryFieldErrors(res.code, values);
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors);
        setRefusals((n) => n + 1);
      } else setFormError(tr(errorKey(res.code)));
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="link" className="-my-2 min-h-11 shrink-0 px-2">
          {t("card.edit")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <form ref={formRef} onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader className="pr-6 text-left">
            <DialogTitle className="leading-snug">{t("edit.title")}</DialogTitle>
            <DialogDescription>{t("edit.description")}</DialogDescription>
          </DialogHeader>
          <InjuryFieldsSection idPrefix={`edit-${reportId}`} values={values} onChange={change} errors={errors} />
          {formError ? (
            <p role="alert" className="rounded-md bg-primary-soft px-4 py-3 text-label font-semibold text-primary">
              {formError}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)}>
              {tr("actions.cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {tr("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
