"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, ImageIcon, Upload } from "lucide-react";
import { PackageFilter, PackagePrice } from "@/components/package-picker";
import { usePendingNav } from "@/components/pending-nav";
import { StickyActionBar } from "@/components/sticky-action-bar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { StatusPill } from "@/components/ui/status-pill";
import { ErrorBox, InlineNote, Phrases } from "@/features/portal/components/screen-parts";
import { packageLabel } from "@/lib/class-label";
import { packageChoice } from "@/lib/package-groups";
import { cn, formatBaht, formatThaiDate, todayInBangkok } from "@/lib/utils";
import { submitPurchase } from "../actions";
import { formatPrice, megabytes, purchaseQuery, summaryLines, type PurchaseMethod, type PurchaseState } from "../purchase-helpers";
import { PromptPayPanel, TransferPanel } from "../purchase-pay";
import { ChildRow, PurchaseStepper, PurchaseSummary, StepTitle } from "../purchase-ui";
import type { PurchaseOptions, PurchaseTemplate } from "../queries";
import { amountKey, previewTotal, SLIP_MAX_BYTES, SLIP_TYPES } from "../shared";
import { transferDateProblem } from "../transfer-date";
import { TransferDateField } from "./transfer-date-field";
import { useErrorText } from "./use-error-text";

/**
 * Every slip is re-encoded as JPEG in the browser (≈150 KB): keeps uploads fast and R2 storage small (ADR 0002).
 * 1200 px on the long side is enough to read a bank slip.
 */
const SHRINK_MAX_SIDE = 1200;
const SHRINK_QUALITY = 0.75;

async function shrinkImage(file: File): Promise<File> {
  if (typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, SHRINK_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", SHRINK_QUALITY));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file; // e.g. HEIC the browser cannot decode: send as is
  }
}

/** Radio glyph from Figma M3: 22 px ring (ink-3 when off), ink ring with an ink dot when on. */
function RadioMark({ on }: { on: boolean }) {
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

/** Checkbox glyph from Figma M3/M3b: 22 px, radius 6; ticked = red fill with a white check. */
function CheckMark({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-[22px] shrink-0 items-center justify-center rounded-[6px]",
        on ? "bg-primary text-primary-foreground" : "border-2 border-subtle-foreground",
      )}
    >
      {on ? <Check className="size-4" strokeWidth={3} /> : null}
    </span>
  );
}

type Failure = { code: string } | null;

/**
 * Parent purchase in three steps (Figma M3 186:388, M3b 219:747, M4 187:199, M4b 219:828, M5 187:262, M5c 213:689).
 * The step, package, membership and method live in the URL (`purchaseQuery`), so the back header and the browser
 * back button go to the previous step; the picked slip stays in memory. Submits `submitPurchase` with
 * student_id, template_id, with_membership, method, the day on the slip (M5d, today until changed) and the slip.
 */
export function PurchaseForm({
  options,
  qrByAmount,
  state,
  lastTemplateId,
  canChangeStudent,
}: {
  options: PurchaseOptions;
  qrByAmount: Record<string, string | null>;
  state: PurchaseState;
  lastTemplateId: string | null;
  canChangeStudent: boolean;
}) {
  const t = useTranslations("payments.buy");
  const tc = useTranslations();
  const errorText = useErrorText();
  const router = useRouter();
  const { navigate } = usePendingNav();
  const [pending, startTransition] = useTransition();

  const { payment, vat, templates, student } = options;
  const methods: PurchaseMethod[] = [
    ...(payment.promptpay_id ? (["promptpay"] as const) : []),
    ...(payment.bank_account ? (["transfer"] as const) : []),
  ];

  // Step 1 choices are edited here and written to the URL on "ถัดไป"; steps 2 and 3 read the URL.
  const [templateId, setTemplateId] = useState(state.templateId);
  const [optionalMembership, setOptionalMembership] = useState(state.renew);
  const [method, setMethod] = useState<PurchaseMethod>(state.method);
  const [slip, setSlip] = useState<File | null>(null);
  const [slipError, setSlipError] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure>(null);
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [showDateError, setShowDateError] = useState(false);
  const dateRef = useRef<HTMLButtonElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [previewReady, setPreviewReady] = useState(false);

  const step = state.step;
  const chosenId = step === 1 ? templateId : state.templateId;
  const renew = step === 1 ? optionalMembership : state.renew;
  const payMethod = step === 3 ? state.method : method;

  // Decode the picked slip and draw it on a canvas: no URL from the file reaches the DOM
  // (CodeQL js/xss-through-dom). A file the browser cannot decode (e.g. HEIC on Chrome) shows no preview.
  useEffect(() => {
    setPreviewReady(false);
    if (!slip || typeof createImageBitmap !== "function") return;
    let cancelled = false;
    createImageBitmap(slip)
      .then((bitmap) => {
        const canvas = previewRef.current;
        if (!cancelled && canvas) {
          const scale = Math.min(1, 400 / Math.max(bitmap.width, bitmap.height));
          canvas.width = Math.round(bitmap.width * scale);
          canvas.height = Math.round(bitmap.height * scale);
          canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          setPreviewReady(true);
        }
        bitmap.close();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slip, step]);

  const template = templates.find((x) => x.id === chosenId);
  const withMembership = options.membership_required || renew;
  const preview = previewTotal(template?.price ?? 0, options.membership_price, withMembership, vat);
  const qr = qrByAmount[amountKey(preview.total)] ?? null;
  const label = (x: PurchaseTemplate) => packageLabel(tc, { class_types: x.class_types, sessions: x.sessions, days: x.duration_days });
  const membershipLabel = options.membership_kind === "new" ? t("membershipNew") : t("membershipRenewal");
  const vatNote = vat.enabled ? t("vatIncluded", { rate: vat.rate }) : null;

  const today = todayInBangkok();
  const transferredOn = pickedDate ?? today;
  const dateProblem = transferDateProblem(transferredOn, today);

  function go(next: Partial<PurchaseState>) {
    const s: PurchaseState = { step, templateId: chosenId, renew, method: payMethod, ...next };
    navigate(`/portal/buy/${student.id}${purchaseQuery(s)}`);
  }

  function onPick(file: File | undefined) {
    setSlipError(null);
    setFailure(null);
    if (!file) return;
    if (!(file.type in SLIP_TYPES)) return setSlipError(t("slipNotImage"));
    if (file.size > SLIP_MAX_BYTES) return setSlipError(t("slipTooBig"));
    setSlip(file);
  }

  function submit() {
    if (!template || !slip) return;
    setFailure(null);
    if (dateProblem) {
      setShowDateError(true);
      dateRef.current?.focus();
      return;
    }
    startTransition(async () => {
      try {
        const form = new FormData();
        form.set("student_id", student.id);
        form.set("template_id", template.id);
        form.set("with_membership", withMembership ? "1" : "0");
        form.set("method", payMethod);
        form.set("transferred_on", transferredOn);
        form.set("slip", await shrinkImage(slip));
        const res = await submitPurchase(form);
        if (!res.ok) {
          setFailure({ code: res.code });
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        router.replace(`/portal/buy/${student.id}?sent=1`);
      } catch (err) {
        console.error("[submitPurchase]", err);
        setFailure({ code: "NETWORK" });
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  const total = (
    <span className="grid">
      <span className="text-meta text-muted-foreground">{vat.enabled ? t("totalLabelVat") : t("totalLabel")}</span>
      <span className="font-heading text-[1.375rem] leading-[1.35] font-medium whitespace-nowrap tabular-nums">
        {t("amount", { amount: formatBaht(preview.total) })}
      </span>
    </span>
  );
  const bar = "-mb-4";

  if (step === 1) {
    const choice = packageChoice(templates, templateId);
    const membershipLine = student.membership_expires_on
      ? t(options.membership_required ? "membershipExpired" : "membershipUntil", { date: formatThaiDate(student.membership_expires_on) })
      : t("noMembership");
    return (
      <div className="flex flex-1 flex-col gap-5">
        <PurchaseStepper step={1} />
        <ChildRow
          name={student.name}
          line={membershipLine}
          action={
            canChangeStudent ? (
              <Button asChild variant="secondary" className="min-h-11">
                <Link href="/portal/buy">{t("changeStudent")}</Link>
              </Button>
            ) : null
          }
        />
        <section className="grid gap-2.5">
          <StepTitle id="buy-package-title" title={t("package")} />
          <PackageFilter choice={choice} onPick={setTemplateId} />
          <div role="radiogroup" aria-labelledby="buy-package-title" className="grid gap-2.5">
            {choice.shown.map((x) => {
              const on = x.id === templateId;
              return (
                <label
                  key={x.id}
                  className={cn(
                    "flex cursor-pointer items-center gap-3.5 rounded-2xl bg-card transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                    on ? "border-2 border-foreground p-[15px]" : "border p-4 hover:bg-muted/50",
                  )}
                >
                  <input
                    type="radio"
                    name="template"
                    value={x.id}
                    checked={on}
                    onChange={() => setTemplateId(x.id)}
                    className="sr-only"
                  />
                  <RadioMark on={on} />
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-body font-semibold">
                      <Phrases text={label(x)} />
                    </span>
                    {x.id === lastTemplateId ? <StatusPill tone="gold">{t("regular")}</StatusPill> : null}
                    {x.weekly_limit ? (
                      <span className="w-full text-meta text-muted-foreground">{tc("package.perWeek", { count: x.weekly_limit })}</span>
                    ) : null}
                  </span>
                  <PackagePrice price={x.price} listPrice={x.list_price} unit={t("baht")} />
                </label>
              );
            })}
          </div>
        </section>

        {options.membership_required ? (
          <div className="flex items-start gap-3.5 rounded-2xl border-2 border-primary bg-primary-soft p-[15px]">
            <CheckMark on />
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="text-label font-semibold">{membershipLabel}</span>
              <span className="text-meta text-muted-foreground">{t("membershipRequired")}</span>
            </span>
            <span className="shrink-0 text-label font-medium whitespace-nowrap">
              {t("amount", { amount: formatPrice(options.membership_price) })}
            </span>
          </div>
        ) : (
          <label
            className={cn(
              "flex cursor-pointer items-start gap-3.5 rounded-2xl transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
              optionalMembership ? "border-2 border-primary bg-primary-soft p-[15px]" : "bg-muted p-4",
            )}
          >
            <input
              type="checkbox"
              checked={optionalMembership}
              onChange={(e) => setOptionalMembership(e.target.checked)}
              className="sr-only"
            />
            <CheckMark on={optionalMembership} />
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="text-label font-semibold">{t("membershipAhead")}</span>
              <span className="text-meta text-muted-foreground">
                {optionalMembership && student.membership_expires_on
                  ? t("membershipAheadOn", { date: formatThaiDate(student.membership_expires_on) })
                  : t("membershipOptional")}
              </span>
            </span>
            <span className="shrink-0 text-label font-medium whitespace-nowrap">
              {t("amount", { amount: formatPrice(options.membership_price) })}
            </span>
          </label>
        )}

        <StickyActionBar summary={total} className={bar}>
          <Button size="lg" disabled={!template} onClick={() => go({ step: 2, templateId, renew: optionalMembership })}>
            {t("next")}
          </Button>
        </StickyActionBar>
      </div>
    );
  }

  const child = <ChildRow name={student.name} line={t("buyingFor")} />;
  const packageLine = [template ? label(template) : null, withMembership ? membershipLabel : null, vatNote].filter(Boolean).join(" · ");

  if (step === 2) {
    return (
      <div className="flex flex-1 flex-col gap-5">
        <PurchaseStepper step={2} />
        {child}
        <Card className="gap-5 p-5">
          <div className="grid justify-items-center gap-0.5 text-center">
            <p className="text-meta text-muted-foreground">{t("toPay")}</p>
            <p className="font-heading text-[2.25rem] leading-[1.35] font-medium tabular-nums">
              {t("amount", { amount: formatBaht(preview.total) })}
            </p>
            <p className="text-meta text-muted-foreground">{packageLine}</p>
          </div>
          {methods.length > 1 ? (
            <Segmented
              fill
              aria-label={t("method")}
              value={method}
              onValueChange={setMethod}
              options={methods.map((m) => ({ value: m, label: t(`methods.${m}`) }))}
            />
          ) : null}
          {method === "promptpay" && payment.promptpay_id ? (
            <PromptPayPanel qr={qr} promptpayId={payment.promptpay_id} total={preview.total} />
          ) : payment.bank_account ? (
            <TransferPanel bankAccount={payment.bank_account} total={preview.total} />
          ) : null}
        </Card>
        <InlineNote>{t("payNote")}</InlineNote>
        <StickyActionBar className={bar}>
          <Button size="lg" onClick={() => go({ step: 3, method })}>
            {t("paid")}
          </Button>
        </StickyActionBar>
      </div>
    );
  }

  const items = [
    ...(template ? [{ label: label(template), amount: template.price }] : []),
    ...(withMembership ? [{ label: membershipLabel, amount: options.membership_price }] : []),
  ];
  return (
    <div className="flex flex-1 flex-col gap-5">
      <PurchaseStepper step={3} />
      {failure ? (
        <ErrorBox title={t("failedTitle")} body={failure.code === "NETWORK" ? t("failedNetwork") : errorText(failure.code)} />
      ) : null}
      {child}
      <StepTitle title={t("slipTitle")} hint={t("slipHint")} />
      <div className="grid gap-1.5">
        <input
          id="buy-slip"
          type="file"
          accept={Object.keys(SLIP_TYPES).join(",")}
          className="peer sr-only"
          aria-invalid={slipError ? true : undefined}
          aria-describedby={slipError ? "buy-slip-error" : undefined}
          onChange={(e) => {
            onPick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {slip ? (
          <div className="flex items-center gap-4 rounded-xl border-[1.5px] border-foreground bg-card p-4 peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/40">
            <div className="flex h-32 w-22 shrink-0 items-center justify-center overflow-hidden rounded-sm border bg-muted text-subtle-foreground">
              <canvas
                ref={previewRef}
                role="img"
                aria-label={t("slipPreview")}
                hidden={!previewReady}
                className="h-auto max-h-full w-auto max-w-full"
              />
              {previewReady ? null : <ImageIcon className="size-6" aria-hidden />}
            </div>
            <div className="grid min-w-0 flex-1 justify-items-start gap-1.5">
              <p className="flex items-center gap-1.5 text-meta font-semibold text-success-foreground">
                <Check className="size-[18px]" strokeWidth={2.5} aria-hidden /> {t("slipPicked")}
              </p>
              <p className="w-full truncate text-label font-medium">{slip.name}</p>
              <p className="text-meta text-muted-foreground">{t("slipSize", { size: megabytes(slip.size) })}</p>
              <label htmlFor="buy-slip" className={cn(buttonVariants({ variant: "outline" }), "min-h-11 cursor-pointer")}>
                {t("slipChange")}
              </label>
            </div>
          </div>
        ) : (
          <label
            htmlFor="buy-slip"
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-[1.5px] border-dashed bg-card px-4 py-8 text-center hover:bg-muted/50 peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/40",
              slipError ? "border-primary" : "border-subtle-foreground",
            )}
          >
            <Upload className="size-7 text-muted-foreground" aria-hidden />
            <span className="text-body font-semibold">{t("slipPick")}</span>
            <span className="text-meta text-muted-foreground">{t("slipPickHint")}</span>
          </label>
        )}
        {slipError ? (
          <p id="buy-slip-error" role="alert" className="text-label font-semibold text-primary">
            {slipError}
          </p>
        ) : null}
      </div>
      <TransferDateField
        ref={dateRef}
        id="buy-transfer-date"
        label={t("transferDate")}
        hint={t("transferDateHint")}
        error={showDateError && dateProblem ? t(`transferDateErrors.${dateProblem}`) : undefined}
        required
        lastDay={today}
        value={transferredOn}
        onValueChange={setPickedDate}
        onBlur={() => setShowDateError(true)}
      />
      <PurchaseSummary
        lines={summaryLines(items, vat, preview)}
        vatRate={vat.enabled ? vat.rate : null}
        vatAmount={preview.vat}
        total={preview.total}
        method={t(`methods.${payMethod}`)}
      />
      <InlineNote>{t("reviewNote")}</InlineNote>
      <StickyActionBar className={bar}>
        <Button size="lg" disabled={pending || !template || !slip} onClick={submit}>
          {pending ? t("submitting") : failure ? t("retry") : t("submit")}
        </Button>
      </StickyActionBar>
    </div>
  );
}
