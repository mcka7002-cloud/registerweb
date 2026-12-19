"use client";

import { Field } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import { earliestTransferDate } from "../transfer-date";

/**
 * "วันที่โอน" on M5d (parent) and D1f (staff): a day from 30 days before `lastDay` up to `lastDay`. Days outside that range cannot be
 * picked, but a given date can already be outside it, so the caller checks with `transferDateProblem` and passes the
 * text as `error`.
 */
export function TransferDateField({
  ref,
  id,
  label,
  hint,
  error,
  lastDay,
  value,
  required,
  onValueChange,
  onBlur,
}: {
  ref?: React.Ref<HTMLButtonElement>;
  id: string;
  label: string;
  hint: string;
  error?: string;
  lastDay: string;
  value: string;
  required?: boolean;
  onValueChange: (value: string) => void;
  onBlur: () => void;
}) {
  return (
    <Field label={label} htmlFor={id} required={required} hint={hint} error={error}>
      <DateField
        ref={ref}
        id={id}
        required={required}
        min={earliestTransferDate(lastDay)}
        max={lastDay}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : `${id}-hint`}
        onValueChange={onValueChange}
        onBlur={onBlur}
      />
    </Field>
  );
}
