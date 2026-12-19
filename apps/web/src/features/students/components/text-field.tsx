"use client";

import { DateField } from "@/components/ui/date-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Label + input pair for the student forms. `hint` is read out with the field, e.g. why it is disabled. */
export function TextField({
  id,
  label,
  value,
  onChange,
  type = "text",
  required,
  disabled,
  hint,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={className ?? "grid content-start gap-2"}>
      <Label htmlFor={id}>{label}</Label>
      {type === "date" ? (
        <DateField
          id={id}
          required={required}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          value={value}
          onValueChange={onChange}
        />
      ) : (
        <Input
          id={id}
          type={type}
          required={required}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          value={value}
          step={type === "number" ? "0.1" : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {hint ? (
        <p id={`${id}-hint`} className="text-meta text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
