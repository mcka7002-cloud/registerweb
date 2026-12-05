"use client";

import { useTranslations } from "next-intl";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatThaiDate } from "@/lib/utils";
import { INJURY_HELPERS_MAX, INJURY_TEXT_MAX, type InjuryField, type InjuryInput, type InjuryProblem } from "../format";

export const textareaClass =
  "min-h-24 w-full rounded-md border border-input bg-card px-3.5 py-3 text-body outline-none placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-[1.5px] aria-invalid:border-primary";

/**
 * The fields of an injury record (T5 and the D3e edit dialog): เวลาที่เกิด, เกิดอะไรขึ้น, ดูแลอย่างไร, ครูที่ช่วยดูแล,
 * แจ้งผู้ปกครองเวลา. Times are clock times on the record's date; `beforeInformed` goes above the call time (the call button).
 */
export function InjuryFieldsSection({
  idPrefix,
  values,
  onChange,
  errors,
  beforeInformed,
}: {
  idPrefix: string;
  values: InjuryInput;
  onChange: (patch: Partial<InjuryInput>) => void;
  errors: Partial<Record<InjuryField, InjuryProblem>>;
  /** T5's call button: it goes above the call time, whose hint then says the button fills it in */
  beforeInformed?: React.ReactNode;
}) {
  const t = useTranslations("injury");
  const error = (f: InjuryField) => (errors[f] ? t(`errors.${f}.${errors[f]}`) : undefined);
  const id = (f: string) => `${idPrefix}-${f}`;
  const otherDay = values.informedTime !== "" && values.informedDate !== "" && values.informedDate !== values.occurredDate;
  const informedHint =
    [
      otherDay ? t("fields.informedOnDate", { date: formatThaiDate(values.informedDate) }) : null,
      beforeInformed ? t("fields.informedHint") : null,
    ]
      .filter(Boolean)
      .join(" · ") || undefined;

  return (
    <>
      <Field label={t("fields.occurred")} htmlFor={id("occurred")} error={error("occurred")}>
        <Input
          id={id("occurred")}
          type="time"
          value={values.occurredTime}
          onChange={(e) => onChange({ occurredTime: e.target.value })}
          aria-invalid={errors.occurred ? true : undefined}
          aria-describedby={errors.occurred ? `${id("occurred")}-error` : undefined}
          className="tabular-nums"
        />
      </Field>
      <Field label={t("fields.whatHappened")} htmlFor={id("what")} error={error("what_happened")}>
        <textarea
          id={id("what")}
          value={values.whatHappened}
          onChange={(e) => onChange({ whatHappened: e.target.value })}
          maxLength={INJURY_TEXT_MAX}
          rows={3}
          className={textareaClass}
          aria-invalid={errors.what_happened ? true : undefined}
          aria-describedby={errors.what_happened ? `${id("what")}-error` : undefined}
        />
      </Field>
      <Field label={t("fields.careGiven")} htmlFor={id("care")} error={error("care_given")}>
        <textarea
          id={id("care")}
          value={values.careGiven}
          onChange={(e) => onChange({ careGiven: e.target.value })}
          maxLength={INJURY_TEXT_MAX}
          rows={3}
          className={textareaClass}
          aria-invalid={errors.care_given ? true : undefined}
          aria-describedby={errors.care_given ? `${id("care")}-error` : undefined}
        />
      </Field>
      <Field label={t("fields.helpers")} htmlFor={id("helpers")} error={error("helpers")}>
        <Input
          id={id("helpers")}
          value={values.helpers}
          onChange={(e) => onChange({ helpers: e.target.value })}
          maxLength={INJURY_HELPERS_MAX}
          placeholder={t("fields.helpersPlaceholder")}
          autoComplete="off"
          aria-invalid={errors.helpers ? true : undefined}
          aria-describedby={errors.helpers ? `${id("helpers")}-error` : undefined}
        />
      </Field>
      {beforeInformed}
      <Field label={t("fields.informed")} htmlFor={id("informed")} hint={informedHint} error={error("informed")}>
        <Input
          id={id("informed")}
          type="time"
          value={values.informedTime}
          onChange={(e) => onChange({ informedTime: e.target.value })}
          aria-invalid={errors.informed ? true : undefined}
          aria-describedby={errors.informed ? `${id("informed")}-error` : informedHint ? `${id("informed")}-hint` : undefined}
          className="tabular-nums"
        />
      </Field>
    </>
  );
}
