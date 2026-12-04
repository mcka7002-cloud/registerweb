"use client";

import { useTranslations } from "next-intl";
import { errorKey } from "@/lib/utils";

/** Thai text for an action error code: `import.errors.<CODE>`, then common `errors.<CODE>`, else UNKNOWN. */
export function useImportErrorText() {
  const t = useTranslations();
  return (code: string): string => {
    if (t.has(`import.errors.${code}`)) return t(`import.errors.${code}`);
    return t(errorKey(code));
  };
}

/** How to fix one field of a row: the text for that field (`import.rowErrors.<field>.<CODE>`), else the one for the code. */
export function useRowErrorText() {
  const t = useTranslations();
  const errorText = useImportErrorText();
  return (field: string, code: string): string => {
    for (const key of [`import.rowErrors.${field}.${code}`, `import.rowErrors.${code}`]) if (t.has(key)) return t(key);
    return errorText(code);
  };
}
