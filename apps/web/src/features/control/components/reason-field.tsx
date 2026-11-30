"use client";

import { Field } from "@/components/ui/field";

/** Multi-line reason input used by the void review dialogs (RW Field look: label above, radius 12, 16 px text). */
export function ReasonField({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <Field label={label} htmlFor={id}>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={500}
        rows={3}
        className="w-full rounded-md border border-input bg-card px-3.5 py-3 text-body text-foreground outline-none placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
      />
    </Field>
  );
}
