import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Choice chip (Figma T1 class times, T1b/K4 reasons, T2 "มาเรียน/ไม่มา", D6b void reasons): a pill button.
 * Selected = primary-soft fill, 2 px red border, check icon, red SemiBold 15. Not selected = white, 1 px line,
 * ink Regular 15. Pass `role="radio"` + `aria-checked` for single choice, or leave the default `aria-pressed`.
 */
function ChoiceChip({
  selected,
  className,
  children,
  type = "button",
  ...props
}: React.ComponentProps<"button"> & { selected: boolean }) {
  // radio chips announce checked, toggle chips announce pressed
  const state = props.role === "radio" ? { "aria-checked": selected } : { "aria-pressed": selected };
  return (
    <button
      type={type}
      data-slot="choice-chip"
      data-selected={selected}
      {...state}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2.5 text-label whitespace-nowrap transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-40",
        selected
          ? "border-2 border-primary bg-primary-soft px-[15px] font-semibold text-primary"
          : "border border-border bg-card font-normal text-foreground hover:bg-muted",
        className,
      )}
      {...props}
    >
      {selected ? <Check className="size-4 shrink-0" aria-hidden /> : null}
      {children}
    </button>
  );
}

export { ChoiceChip };
