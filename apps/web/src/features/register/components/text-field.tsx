"use client";

import { useTranslations } from "next-intl";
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
      <Input
        id={id}
        name={name}
        type={type}
        required={required}
        aria-invalid={bad || undefined}
        aria-describedby={bad ? `${id}-error` : undefined}
        {...rest}
      />
    </Field>
  );
}
