"use client";

import { QueryLink, usePendingNav } from "@/components/pending-nav";
import { cn } from "@/lib/utils";

/**
 * Segmented control (Figma M4 "Segmented", M6 gender, D1 "Tabs"): sunken track, radius 12, 4 px inset; the chosen
 * segment is a white raised pill (radius 9) with ink SemiBold 15, the others ink-2 Medium 15.
 * `fill` makes segments share the width equally (M4, M6); without it they hug their labels (D1 tabs).
 */
const track = "flex gap-1 rounded-md bg-muted p-1";
const segment =
  "inline-flex min-h-10 items-center justify-center rounded-[9px] px-4 py-2 text-label whitespace-nowrap transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none";
const on = "bg-card font-semibold text-foreground shadow-[0_1px_1.5px_rgba(36,31,33,0.12)]";
const off = "font-medium text-muted-foreground hover:text-foreground";

export interface SegmentOption<V extends string> {
  value: V;
  label: React.ReactNode;
}

/** Choice between a few values (radio group). Controlled. */
export function Segmented<V extends string>({
  options,
  value,
  onValueChange,
  fill = false,
  className,
  ...aria
}: {
  options: SegmentOption<V>[];
  value: V;
  onValueChange: (value: V) => void;
  fill?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <div role="radiogroup" className={cn(track, fill ? "w-full" : "w-fit", className)} {...aria}>
      {options.map((o) => {
        const checked = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onValueChange(o.value)}
            className={cn(segment, fill && "flex-1", checked ? on : off)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Same look for page tabs that are links (e.g. D1 "รอตรวจ · รับเงินวันนี้ · ปฏิเสธล่าสุด" as ?tab=…). */
export function SegmentedLinks({
  items,
  className,
  "aria-label": ariaLabel,
}: {
  items: { href: string; label: React.ReactNode; active: boolean }[];
  className?: string;
  "aria-label"?: string;
}) {
  const { pending } = usePendingNav();
  const picked = items.some((item) => item.href === pending?.href) ? pending?.href : null;
  return (
    <nav aria-label={ariaLabel} className={cn(track, "w-fit max-w-full overflow-x-auto", className)}>
      {items.map((item) => (
        <QueryLink
          key={item.href}
          href={item.href}
          scroll={false}
          aria-current={item.active ? "page" : undefined}
          className={cn(segment, (picked ? item.href === picked : item.active) ? on : off)}
        >
          {item.label}
        </QueryLink>
      ))}
    </nav>
  );
}
