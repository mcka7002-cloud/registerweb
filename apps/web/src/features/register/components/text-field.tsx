"use client";

import { useTranslations } from "next-intl";
import { DateField } from "@/components/ui/date-field";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { RegistrationField } from "../schema";

export type Invalid = ReadonlySet<RegistrationField>;

/** One labelled box (RW Field): label above, red SemiBold 15 error that says how to fix it. */
export function TextField({
  name,
  label,
  invalid,
  type = "text",
  required = false,
  ...rest
}: {
  name: RegistrationField;
  label: string;
  invalid: Invalid;
  type?: string;
  required?: boolean;
} & Omit<React.ComponentProps<"input">, "name">) {
  const t = useTranslations("register");
  const id = `reg-${name}`;
  const bad = invalid.has(name);
  return (
    <Field label={label} htmlFor={id} required={required} error={bad ? t(`fieldErrors.${name}`) : undefined}>
      {type === "date" ? (
        <DateField
          id={id}
          name={name}
          required={required}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? `${id}-error` : undefined}
          value={rest.value === undefined ? undefined : String(rest.value)}
          // the form only reads `target.value`, the same as from a native input
          onValueChange={(v) => rest.onChange?.({ target: { value: v } } as React.ChangeEvent<HTMLInputElement>)}
        />
      ) : (
        <Input
          id={id}
          name={name}
          type={type}
          required={required}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? `${id}-error` : undefined}
          {...rest}
        />
      )}
    </Field>
  );
}
