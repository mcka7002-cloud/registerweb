import { useTranslations } from "next-intl";
import { Check, CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** Presentational parts of the parent booking screens (M9, M9b, M9c). Translations only: usable on server and client. */

/** M9/M9b stepper: two 6 px bars (done and current = ink, ahead = line), then "ขั้นที่ N จาก 2" + the step name. */
export function PickStepper({ step }: { step: 1 | 2 }) {
  const t = useTranslations("booking.pick");
  return (
    <div className="grid gap-2.5">
      <div className="flex gap-1.5" aria-hidden>
        {[1, 2].map((n) => (
          <span key={n} className={cn("h-1.5 flex-1 rounded-[3px]", n <= step ? "bg-foreground" : "bg-border")} />
        ))}
      </div>
      <p className="flex gap-2 text-meta">
        <span className="text-muted-foreground">{t("stepOf", { step })}</span>
        <span className="font-semibold">{t(`steps.${step}`)}</span>
      </p>
    </div>
  );
}

/** Checkbox glyph of M9/M9c: 22 px, radius 6; ticked = ink fill with a white check. */
export function TickBox({ on, disabled }: { on: boolean; disabled?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-[22px] shrink-0 items-center justify-center rounded-[6px]",
        on ? "bg-foreground text-primary-foreground" : "border-2 border-subtle-foreground",
        disabled && !on && "border-border bg-muted",
      )}
    >
      {on ? <Check className="size-4" strokeWidth={3} /> : null}
    </span>
  );
}

/** Warm warning box of M9b/M9c ("ยืนยันแล้วเปลี่ยน…เองไม่ได้"): alert 20 + 14 px ink text. */
export function WarnBox({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-start gap-2.5 rounded-lg bg-warning px-4 py-3 text-meta text-foreground", className)}>
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-warning-foreground" aria-hidden />
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  );
}

/** Left side of the sticky bar: a 14 px label over a Mitr 22 number ("เลือกแล้ว / 2 จาก 2 วัน"). */
export function BarSummary({ label, value }: { label: string; value: string }) {
  return (
    <span className="grid">
      <span className="text-meta text-muted-foreground">{label}</span>
      <span className="font-heading text-[1.375rem] leading-[1.35] font-medium whitespace-nowrap tabular-nums">{value}</span>
    </span>
  );
}
