"use client";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { earliestTransferDate } from "../transfer-date";

/**
 * "วันที่โอน" on M5d (parent) and D1f (staff): a day from 30 days before `lastDay` up to `lastDay`. `min` and `max` only
 * grey out days in the picker, and iPhone ignores them, so the caller checks with `transferDateProblem` and passes the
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
  ref?: React.Ref<HTMLInputElement>;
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
      <Input
        ref={ref}
        id={id}
        type="date"
        required={required}
        min={earliestTransferDate(lastDay)}
        max={lastDay}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : `${id}-hint`}
        onChange={(e) => onValueChange(e.target.value)}
        onBlur={onBlur}
      />
    </Field>
  );
}
