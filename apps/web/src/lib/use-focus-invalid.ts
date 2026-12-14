"use client";

import { useEffect, useRef } from "react";

/**
 * After a refused save, moves focus to the first field marked `aria-invalid` inside the returned ref, so a phone user sees
 * the message next to it. Bump `refusals` once per refused save (not while typing).
 */
export function useFocusInvalid<T extends HTMLElement>(refusals: number) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (refusals > 0) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [refusals]);
  return ref;
}
