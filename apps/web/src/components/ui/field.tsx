import * as React from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * RW Field (Figma page 09, node 184:70): the label always sits above the box, an optional hint under it, and an
 * error in red SemiBold 15 that says how to fix it. Pass the control (Input, Select, Textarea…) as children and
 * give it the same `id` as `htmlFor`; set `aria-invalid` on the control when `error` is shown.
 */
function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const hintId = htmlFor && hint ? `${htmlFor}-hint` : undefined;
  const errorId = htmlFor && error ? `${htmlFor}-error` : undefined;
  return (
    <div data-slot="field" className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required ? <span aria-hidden>*</span> : null}
      </Label>
      {children}
      {hint && !error ? (
        <p id={hintId} className="text-help text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-label font-semibold text-primary">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export { Field };
