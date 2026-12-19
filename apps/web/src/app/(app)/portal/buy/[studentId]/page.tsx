import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Phone, UserX } from "lucide-react";
import { z } from "zod";
import { EmptyState } from "@/components/empty-state";
import { FocusHeader } from "@/components/focus-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea } from "@/components/pending-nav";
import { Button } from "@/components/ui/button";
import { PurchaseForm } from "@/features/payments/components/purchase-form";
import { parsePurchaseState, purchaseQuery, type PurchaseMethod } from "@/features/payments/purchase-helpers";
import { getPurchaseContext } from "@/features/payments/purchase-queries";
import { PurchaseSent } from "@/features/payments/purchase-sent";
import { promptPayQrDataUrl } from "@/features/payments/qr";
import { getPurchaseOptions } from "@/features/payments/queries";
import { amountKey, previewTotal } from "@/features/payments/shared";
import { requireRole } from "@/lib/auth";

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * ซื้อแพ็กเกจ / ต่ออายุสมาชิก: three steps (M3–M5) driven by `?step=&package=&renew=&method=`, the sent screen (M5b,
 * `?sent=1`) and the waiting state while a slip is under review.
 */
async function BuyPackagePageContent({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const me = await requireRole("customer");
  const [{ studentId }, sp, t] = await Promise.all([params, searchParams, getTranslations("payments.buy")]);
  const portalHref = `/portal?s=${studentId}`;

  const options = z.guid().safeParse(studentId).success ? await getPurchaseOptions(studentId) : null;
  if (!options) {
    return (
      <>
        <FocusHeader title={t("title")} backHref="/portal" />
        <EmptyState icon={UserX} title={t("notFound")} description={t("notFoundHint")} />
      </>
    );
  }

  const ctx = await getPurchaseContext(me.id, studentId);
  const { payment, pending_order: pendingOrder } = options;

  if (pendingOrder) {
    return (
      <PurchaseSent
        options={{ ...options, pending_order: pendingOrder }}
        sent={sp.sent === "1"}
        slipUrl={ctx.pendingSlipUrl}
        backHref={portalHref}
      />
    );
  }

  const back = (
    <Button asChild variant="outline" size="lg">
      <Link href={portalHref}>{t("back")}</Link>
    </Button>
  );
  const methods: PurchaseMethod[] = [
    ...(payment.promptpay_id ? (["promptpay"] as const) : []),
    ...(payment.bank_account ? (["transfer"] as const) : []),
  ];
  if (methods.length === 0 || options.templates.length === 0) {
    return (
      <>
        <FocusHeader title={t("title")} backHref={portalHref} />
        {methods.length === 0 ? (
          <EmptyState icon={Phone} title={t("noPayment")} description={t("noPaymentHint")} action={back} />
        ) : (
          <EmptyState title={t("noTemplates")} action={back} />
        )}
      </>
    );
  }

  const state = parsePurchaseState(
    sp,
    options.templates.map((x) => x.id),
    methods,
    ctx.lastTemplateId,
  );
  const backHref =
    state.step === 1 ? portalHref : `/portal/buy/${studentId}${purchaseQuery({ ...state, step: state.step === 3 ? 2 : 1 })}`;

  // The QR of the amount to pay, rendered here on the server. Only step 2 shows it, and its choice is in the URL: a branch
  // can sell 20 packages, so drawing every possible amount would cost 40 QR codes per request.
  const qrByAmount: Record<string, string | null> = {};
  const chosen = options.templates.find((x) => x.id === state.templateId);
  if (payment.promptpay_id && state.step === 2 && chosen) {
    const { total } = previewTotal(chosen.price, options.membership_price, options.membership_required || state.renew, options.vat);
    qrByAmount[amountKey(total)] = await promptPayQrDataUrl(payment.promptpay_id, total);
  }

  return (
    <>
      <FocusHeader title={t("title")} backHref={backHref} />
      <PurchaseForm
        options={options}
        qrByAmount={qrByAmount}
        state={state}
        lastTemplateId={ctx.lastTemplateId}
        canChangeStudent={ctx.studentCount > 1}
      />
    </>
  );
}

export default function BuyPackagePage(props: React.ComponentProps<typeof BuyPackagePageContent>) {
  return (
    <PendingArea fallback={<PageSkeleton kind="focus" />}>
      <BuyPackagePageContent {...props} />
    </PendingArea>
  );
}
