import { useTranslations } from "next-intl";
import { User } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { cn, formatBaht } from "@/lib/utils";
import type { PurchaseStep, SummaryLine } from "./purchase-helpers";

/** Presentational parts of the purchase steps (M3–M5). No hooks besides translations: usable on server and client. */

/** M3–M5 "Stepper": three 6 px bars (done and current = ink, ahead = line), then "ขั้น N จาก 3" + the step name. */
export function PurchaseStepper({ step }: { step: PurchaseStep }) {
  const t = useTranslations("payments.buy");
  return (
    <div className="grid gap-2.5">
      <div className="flex gap-1.5" aria-hidden>
        {[1, 2, 3].map((n) => (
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

/** "Paying for (child)" row: avatar 40, SemiBold 15 name, 14 px line, optional action on the right. */
export function ChildRow({ name, line, action }: { name: string; line: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-card px-3.5 py-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <User className="size-5" aria-hidden />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="truncate text-label font-semibold">{name}</span>
        <span className="text-meta text-muted-foreground">{line}</span>
      </span>
      {action}
    </div>
  );
}

/** Mitr 20 section title with an optional 14 px hint (M3 "เลือกแพ็กเกจ", M5 "แนบสลิป"). */
export function StepTitle({ id, title, hint }: { id?: string; title: string; hint?: string }) {
  return (
    <div className="grid gap-1.5">
      <h2 id={id} className="text-[1.25rem] leading-[1.35]">
        {title}
      </h2>
      {hint ? <p className="text-meta text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** M5 "Summary card" (รายการที่ส่ง): items before VAT, the VAT row, the total, and the payment method. */
export function PurchaseSummary({
  lines,
  vatRate,
  vatAmount,
  total,
  method,
}: {
  lines: SummaryLine[];
  /** null when the branch does not charge VAT */
  vatRate: number | null;
  vatAmount: number;
  total: number;
  method: string;
}) {
  const t = useTranslations("payments.buy");
  return (
    <Card className="gap-3 p-5">
      <h2 className="font-sans text-[1.0625rem] font-semibold">{t("summary")}</h2>
      <dl className="grid">
        {lines.map((l) => (
          <div key={l.label} className="flex gap-3 py-1.5 text-label">
            <dt className="min-w-0 flex-1 text-muted-foreground">{l.label}</dt>
            <dd className="shrink-0 font-medium tabular-nums">{formatBaht(l.amount)}</dd>
          </div>
        ))}
        {vatRate !== null ? (
          <div className="flex gap-3 py-1.5 text-label">
            <dt className="min-w-0 flex-1 text-muted-foreground">{t("vat", { rate: vatRate })}</dt>
            <dd className="shrink-0 font-medium tabular-nums">{formatBaht(vatAmount)}</dd>
          </div>
        ) : null}
        <div className="flex items-baseline gap-3 border-t py-1.5">
          <dt className="min-w-0 flex-1 text-body font-semibold">{t("total")}</dt>
          <dd className="shrink-0 font-heading text-[1.375rem] leading-[1.35] font-medium whitespace-nowrap tabular-nums">
            {t("amount", { amount: formatBaht(total) })}
          </dd>
        </div>
      </dl>
      <p className="flex items-center gap-2 text-meta text-muted-foreground">
        {t("method")}
        <StatusPill tone="neutral">{method}</StatusPill>
      </p>
    </Card>
  );
}
