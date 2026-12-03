import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * RW Status pill (Figma page 09, node 184:60): dot + 13 px label.
 * warn = รอตรวจ · ok = ใช้งาน/ยืนยันแล้ว · danger = ปฏิเสธ/หมดอายุ · neutral = ทั่วไป · gold = สาย/สอบ
 */
const statusPillVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-[3px] text-help font-medium whitespace-nowrap",
  {
    variants: {
      tone: {
        warn: "bg-warning text-warning-foreground",
        ok: "bg-success text-success-foreground",
        danger: "bg-primary-soft text-primary-press",
        neutral: "bg-muted text-muted-foreground",
        gold: "bg-gold-soft text-gold-foreground",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type StatusTone = NonNullable<VariantProps<typeof statusPillVariants>["tone"]>;

function StatusPill({
  className,
  tone,
  children,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof statusPillVariants>) {
  return (
    <span data-slot="status-pill" data-tone={tone ?? "neutral"} className={cn(statusPillVariants({ tone }), className)} {...props}>
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      {children}
    </span>
  );
}

/** Count badge on a nav item (e.g. ใบสมัคร 2): red pill, white SemiBold 14. */
function CountBadge({ count, className, ...props }: { count: number } & Omit<React.ComponentProps<"span">, "children">) {
  if (count <= 0) return null;
  return (
    <span
      data-slot="count-badge"
      className={cn("inline-flex min-w-6 shrink-0 items-center justify-center rounded-full bg-primary px-2 text-meta leading-normal font-semibold text-primary-foreground tabular-nums", className)}
      {...props}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export { StatusPill, CountBadge, statusPillVariants };
