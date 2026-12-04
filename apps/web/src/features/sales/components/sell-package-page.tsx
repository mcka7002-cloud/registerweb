"use client";

import { createContext, useContext, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check, CircleCheck, Receipt, User } from "lucide-react";
import { toast } from "sonner";
import { computeVat, type VatBreakdown } from "@registerweb/domain";
import { PackageFilter, PackagePrice } from "@/components/package-picker";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status-pill";
import { useRunAction } from "@/features/admin/use-run-action";
import { packageLabel } from "@/lib/class-label";
import { packageChoice } from "@/lib/package-groups";
import { cn, formatBaht, formatThaiDate } from "@/lib/utils";
import { sellPackage, type SellResult } from "../actions";
import type { SaleContext, SaleTemplate } from "../queries";

const METHODS = ["cash", "transfer", "promptpay"] as const;
type Method = (typeof METHODS)[number];

interface SellState {
  context: SaleContext;
  template: SaleTemplate | undefined;
  templateId: string;
  setTemplateId: (id: string) => void;
  withMembership: boolean;
  setWithMembership: (v: boolean) => void;
  membershipPrice: number;
  method: Method;
  setMethod: (m: Method) => void;
  received: string;
  setReceived: (v: string) => void;
  preview: VatBreakdown;
  result: SellResult | null;
  pending: boolean;
  submit: () => void;
}

const SellContext = createContext<SellState | null>(null);
function useSell(): SellState {
  const s = useContext(SellContext);
  if (!s) throw new Error("useSell outside SellProvider");
  return s;
}

/**
 * T3 · ขายแพ็กเกจ as a page (phone and desktop). Holds the choice so the form and the StickyActionBar (rendered by
 * the server page between them) share it. Submits through the existing `sellPackage` action.
 */
export function SellProvider({
  studentId,
  context,
  hasMembership,
  membershipDue,
  defaultTemplateId,
  children,
}: {
  studentId: string;
  context: SaleContext;
  /** student has had a membership before (→ renewal price) */
  hasMembership: boolean;
  /** membership missing or expired → membership must be included */
  membershipDue: boolean;
  defaultTemplateId?: string | null;
  children: React.ReactNode;
}) {
  const t = useTranslations("sales");
  const first = context.templates.some((x) => x.id === defaultTemplateId) ? defaultTemplateId! : (context.templates[0]?.id ?? "");
  const [templateId, setTemplateId] = useState(first);
  const [withMembership, setWithMembership] = useState(membershipDue);
  const [method, setMethod] = useState<Method>("cash");
  const [received, setReceived] = useState("");
  const [result, setResult] = useState<SellResult | null>(null);
  const { pending, run } = useRunAction();

  const template = context.templates.find((x) => x.id === templateId);
  const membershipPrice = hasMembership ? context.membership.renewal : context.membership.new;
  const preview = computeVat((template?.price ?? 0) + (withMembership ? membershipPrice : 0), context.vat);

  function submit() {
    if (!template) return;
    run(
      () => sellPackage({ student_id: studentId, template_id: template.id, with_membership: withMembership || membershipDue, method }),
      (d) => {
        toast.success(t("sold", { docNo: d.doc_no }));
        setResult(d);
      },
    );
  }

  return (
    <SellContext.Provider
      value={{
        context,
        template,
        templateId,
        setTemplateId,
        withMembership: withMembership || membershipDue,
        setWithMembership,
        membershipPrice,
        method,
        setMethod,
        received,
        setReceived,
        preview,
        result,
        pending,
        submit,
      }}
    >
      {children}
    </SellContext.Provider>
  );
}

function Radio({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-[22px] shrink-0 items-center justify-center rounded-full border-2",
        on ? "border-foreground" : "border-subtle-foreground",
      )}
    >
      {on ? <span className="size-2.5 rounded-full bg-foreground" /> : null}
    </span>
  );
}

/** Student strip, package radio cards, membership checkbox, payment method chips and cash → change. */
export function SellForm({
  studentName,
  membershipExpiresOn,
  membershipDue,
  hasMembership,
  regularTemplateId,
  recommendedTemplateId,
  studentHref,
}: {
  studentName: string;
  membershipExpiresOn: string | null;
  membershipDue: boolean;
  hasMembership: boolean;
  regularTemplateId: string | null;
  recommendedTemplateId: string | null;
  studentHref: string;
}) {
  const t = useTranslations("sales");
  const tc = useTranslations();
  const s = useSell();

  if (s.result) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-6 text-center lg:mx-auto lg:w-full lg:max-w-xl">
        <CircleCheck className="size-11 text-success-foreground" aria-hidden />
        <h2 className="font-heading text-xl font-medium">{t("soldTitle")}</h2>
        <p className="text-label text-muted-foreground">{t("sold", { docNo: s.result.doc_no })}</p>
        <p className="font-heading text-display tabular-nums">{t("amount", { amount: formatBaht(Number(s.result.total)) })}</p>
        <Button asChild variant="outline" className="min-h-11">
          <Link href={studentHref}>{t("back")}</Link>
        </Button>
      </div>
    );
  }

  const label = (x: SaleTemplate) => packageLabel(tc, { class_types: x.class_types, sessions: x.sessions, days: x.duration_days });
  const choice = packageChoice(s.context.templates, s.templateId);
  const total = s.preview.total;
  const receivedNum = Number(s.received.replace(/,/g, ""));
  const hasReceived = s.received.trim() !== "" && Number.isFinite(receivedNum);
  const expired = membershipExpiresOn != null && membershipDue;

  return (
    <div className="mb-6 grid gap-5 lg:mx-auto lg:w-full lg:max-w-xl">
      <div className="flex items-center gap-3 rounded-2xl border bg-card px-3.5 py-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden>
          <User className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-label font-semibold">{studentName}</p>
          <p className="text-meta text-muted-foreground">
            {membershipExpiresOn
              ? expired
                ? t("member.expiredOn", { date: formatThaiDate(membershipExpiresOn) })
                : t("member.until", { date: formatThaiDate(membershipExpiresOn) })
              : t("member.none")}
          </p>
        </div>
        {membershipExpiresOn == null ? (
          <StatusPill tone="neutral">{t("member.new")}</StatusPill>
        ) : expired ? (
          <StatusPill tone="danger">{t("member.expired")}</StatusPill>
        ) : (
          <StatusPill tone="ok">{t("member.active")}</StatusPill>
        )}
      </div>

      <section className="grid gap-2.5" aria-labelledby="sell-pick">
        <h2 id="sell-pick" className="font-heading text-xl font-medium">
          {t("pickTemplate")}
        </h2>
        {s.context.templates.length === 0 ? (
          <p className="rounded-2xl border bg-card p-4 text-label text-muted-foreground">{t("noTemplates")}</p>
        ) : (
          <>
            <PackageFilter choice={choice} onPick={s.setTemplateId} />
            <div role="radiogroup" aria-labelledby="sell-pick" className="grid gap-2.5">
              {choice.shown.map((x) => {
                const on = x.id === s.templateId;
                return (
                  <button
                    key={x.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => s.setTemplateId(x.id)}
                    className={cn(
                      "flex items-center gap-3.5 rounded-2xl bg-card text-left transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
                      on ? "border-2 border-foreground p-[15px]" : "border p-4 hover:bg-muted",
                    )}
                  >
                    <Radio on={on} />
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      <span className="text-body font-semibold text-balance">{label(x)}</span>
                      {x.id === regularTemplateId ? <StatusPill tone="gold">{t("regular")}</StatusPill> : null}
                      {x.id === recommendedTemplateId && x.id !== regularTemplateId ? (
                        <StatusPill tone="gold">{t("recommended")}</StatusPill>
                      ) : null}
                      {x.weekly_limit ? (
                        <span className="w-full text-meta text-muted-foreground">{tc("package.perWeek", { count: x.weekly_limit })}</span>
                      ) : null}
                    </span>
                    <PackagePrice price={x.price} listPrice={x.list_price} unit={t("baht")} />
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      <button
        type="button"
        role="checkbox"
        aria-checked={s.withMembership}
        aria-disabled={membershipDue || undefined}
        onClick={() => (membershipDue ? undefined : s.setWithMembership(!s.withMembership))}
        className={cn(
          "flex items-start gap-3.5 rounded-2xl bg-muted p-4 text-left focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
          membershipDue && "cursor-default",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-[6px]",
            s.withMembership ? "bg-primary text-primary-foreground" : "border-2 border-subtle-foreground",
          )}
        >
          {s.withMembership ? <Check className="size-4" strokeWidth={3} /> : null}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="text-label font-semibold">
            {membershipDue ? t("membership.required") : hasMembership ? t("membership.renewAhead") : t("membership.required")}
          </span>
          <span className="text-meta text-muted-foreground">
            {membershipDue ? t("membership.requiredHint") : t("membership.renewAheadHint")}
          </span>
        </span>
        <span className="shrink-0 text-label font-medium tabular-nums">{t("amount", { amount: formatBaht(s.membershipPrice) })}</span>
      </button>

      <section className="grid gap-3.5 rounded-2xl border bg-card p-4" aria-labelledby="sell-method">
        <h2 id="sell-method" className="text-label font-semibold">
          {t("method")}
        </h2>
        <div role="radiogroup" aria-labelledby="sell-method" className="flex flex-wrap gap-2">
          {METHODS.map((m) => (
            <ChoiceChip key={m} role="radio" selected={s.method === m} onClick={() => s.setMethod(m)}>
              {t(`methods.${m}`)}
            </ChoiceChip>
          ))}
        </div>
        {s.method === "cash" ? (
          <>
            <Field label={t("received")} htmlFor="sell-received">
              <Input
                id="sell-received"
                inputMode="decimal"
                value={s.received}
                onChange={(e) => s.setReceived(e.target.value.replace(/[^\d.,]/g, ""))}
                placeholder={formatBaht(total)}
              />
            </Field>
            {hasReceived ? (
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1 text-label text-muted-foreground">{receivedNum >= total ? t("change") : t("short")}</span>
                <span
                  className={cn(
                    "font-heading text-[22px] leading-[1.35] font-medium tabular-nums",
                    receivedNum < total && "text-primary",
                  )}
                  aria-live="polite"
                >
                  {t("amount", { amount: formatBaht(Math.abs(receivedNum - total)) })}
                </span>
              </div>
            ) : null}
          </>
        ) : null}
        {s.context.vat.enabled ? (
          <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t pt-3 text-meta text-muted-foreground tabular-nums">
            <dt>{t("net")}</dt>
            <dd className="text-right">{formatBaht(s.preview.net)}</dd>
            <dt>{t("vat", { rate: s.context.vat.rate })}</dt>
            <dd className="text-right">{formatBaht(s.preview.vat)}</dd>
            <dt className="col-span-2 text-help">{t("previewNote")}</dt>
          </dl>
        ) : null}
      </section>
    </div>
  );
}

/** Left side of the bottom bar: "ยอดชำระ (รวม VAT)" and the total, big. */
export function SellSummary() {
  const t = useTranslations("sales");
  const s = useSell();
  const amount = s.result ? Number(s.result.total) : s.preview.total;
  return (
    <div className="grid whitespace-nowrap">
      <span className="text-meta text-muted-foreground">
        {s.result ? t("paid") : s.context.vat.enabled ? t("totalVat") : t("total")}
      </span>
      <span className="font-heading text-[22px] leading-[1.35] font-medium tabular-nums">{t("amount", { amount: formatBaht(amount) })}</span>
    </div>
  );
}

/** The one Primary action: "รับเงินและออกใบเสร็จ", then "ดูใบเสร็จ" once sold. */
export function SellSubmit() {
  const t = useTranslations("sales");
  const s = useSell();
  if (s.result) {
    return (
      <Button asChild size="lg">
        <Link href={`/receipts/${s.result.document_id}`}>
          <Receipt /> {t("openReceipt")}
        </Link>
      </Button>
    );
  }
  return (
    <Button size="lg" disabled={s.pending || !s.template} onClick={s.submit}>
      {t("confirm")}
    </Button>
  );
}
