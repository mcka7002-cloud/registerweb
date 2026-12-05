"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorKey } from "@/lib/utils";
import { recordInjury } from "../actions";
import { bkkParts, injuryFieldErrors, type InjuryField, type InjuryInput, type InjuryProblem } from "../format";
import { useFocusInvalid } from "../use-focus-invalid";
import { InjuryFieldsSection } from "./injury-fields";

export interface InjuryStudentOption {
  id: string;
  /** "ภูมิ · ด.ช.ภูมิ ทดสอบ" */
  label: string;
  /** nickname or first name, for the note */
  name: string;
  /** "โทรหาคุณแม่ 081-234-5678" and the digits to dial; null = no number to call */
  call: { label: string; phone: string } | null;
}

/**
 * T5 (Figma 344:2594): pick a child of this class, fill in what happened and how they were cared for, call the parent
 * (the button dials and fills in the call time), save → `record_injury`, then back to the class.
 */
export function InjuryForm({
  sessionId,
  classDate,
  defaultOccurredTime,
  students,
  initialStudentId,
}: {
  sessionId: string;
  /** YYYY-MM-DD: the injury and the call happen on the class day unless the call button says otherwise */
  classDate: string;
  defaultOccurredTime: string;
  students: InjuryStudentOption[];
  initialStudentId?: string;
}) {
  const t = useTranslations("injury");
  const tr = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [studentId, setStudentId] = useState(initialStudentId ?? (students.length === 1 ? students[0].id : ""));
  const [values, setValues] = useState<InjuryInput>({
    occurredDate: classDate,
    occurredTime: defaultOccurredTime,
    whatHappened: "",
    careGiven: "",
    helpers: "",
    informedDate: classDate,
    informedTime: "",
  });
  const [errors, setErrors] = useState<Partial<Record<InjuryField, InjuryProblem>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [refusals, setRefusals] = useState(0);
  const formRef = useFocusInvalid<HTMLFormElement>(refusals);
  const student = students.find((s) => s.id === studentId) ?? null;

  function change(patch: Partial<InjuryInput>) {
    setValues((v) => ({ ...v, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      if ("occurredTime" in patch) delete next.occurred;
      if ("whatHappened" in patch) delete next.what_happened;
      if ("careGiven" in patch) delete next.care_given;
      if ("helpers" in patch) delete next.helpers;
      if ("informedTime" in patch) delete next.informed;
      return next;
    });
  }

  function called() {
    const now = bkkParts(new Date());
    change({ informedDate: now.date, informedTime: now.time });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!student) {
      setErrors((x) => ({ ...x, student: "required" }));
      setRefusals((n) => n + 1);
      return;
    }
    startTransition(async () => {
      const res = await recordInjury({
        session_id: sessionId,
        student_id: student.id,
        occurred_date: values.occurredDate,
        occurred_time: values.occurredTime,
        what_happened: values.whatHappened,
        care_given: values.careGiven,
        helpers: values.helpers,
        informed_date: values.informedDate,
        informed_time: values.informedTime,
      });
      if (res.ok) {
        toast.success(t("saved"));
        router.push(`/staff/sessions/${sessionId}`);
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
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label={t("fields.student")} htmlFor="injury-student" error={errors.student ? t("errors.student.required") : undefined}>
        <Select
          value={studentId}
          onValueChange={(v) => {
            setStudentId(v);
            setErrors((x) => ({ ...x, student: undefined }));
          }}
        >
          <SelectTrigger
            id="injury-student"
            className="w-full"
            aria-invalid={errors.student ? true : undefined}
            aria-describedby={errors.student ? "injury-student-error" : undefined}
          >
            <SelectValue placeholder={t("fields.studentPlaceholder")} />
          </SelectTrigger>
          <SelectContent position="popper">
            {students.map((s) => (
              <SelectItem key={s.id} value={s.id} className="min-h-11 text-body">
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <InjuryFieldsSection
        idPrefix="injury"
        values={values}
        onChange={change}
        errors={errors}
        beforeInformed={
          student?.call ? (
            <Button asChild variant="outline" size="lg" className="w-full whitespace-normal">
              <a href={`tel:${student.call.phone}`} onClick={called}>
                {student.call.label}
              </a>
            </Button>
          ) : null
        }
      />

      <p className="flex gap-3 rounded-md bg-muted px-4 py-3 text-meta text-muted-foreground">
        <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
        <span>{student ? t("note", { name: student.name }) : t("noteNoStudent")}</span>
      </p>

      {formError ? (
        <p role="alert" className="rounded-md bg-primary-soft px-4 py-3 text-label font-semibold text-primary">
          {formError}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {tr("actions.save")}
      </Button>
    </form>
  );
}
