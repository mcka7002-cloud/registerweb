import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusPill } from "@/components/ui/status-pill";
import { PrintReceiptButton } from "@/features/control/components/print-receipt-button";
import { ReceiptDocument } from "@/features/control/components/receipt-document";
import { RequestVoidDialog } from "@/features/control/components/request-void-dialog";
import { VoidRequestCard } from "@/features/control/components/void-request-card";
import { VoidReviewActions } from "@/features/control/components/void-review-actions";
import { formatThaiDay } from "@/features/control/format";
import { getVoidInfo } from "@/features/control/queries";
import { getReceiptPackages, getReceiptPayment } from "@/features/control/receipt";
import { getReceipt } from "@/features/sales/queries";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { cn, formatThaiDateTimeText } from "@/lib/utils";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Print only the receipt sheet on A4: the shell (sidebar, app bars, tab bar) and page chrome are print:hidden.
const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 12mm; }
  main, main > div { padding: 0 !important; max-width: none !important; }
  [data-sonner-toaster] { display: none !important; }
  .receipt-stamp { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;

/**
 * Receipt (Figma D6–D6f): issued → staff may ask to void it (D6b) → waiting for the ผู้ดูแลระบบ (D6c, who approves
 * or rejects here or in คิวตรวจ; the admin who asked can only take it back, D6f) → voided with the "ยกเลิกแล้ว"
 * stamp (D6d). Parents see their own receipts.
 */
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireRole();
  const isStaff = STAFF_ROLES.includes(me.role);
  const isAdmin = me.role === "admin";
  const { id } = await params;
  const [t, tv, tAudit] = await Promise.all([
    getTranslations("receipt"),
    getTranslations("control.void"),
    getTranslations("control.audit"),
  ]);
  const [doc, voidInfo] = UUID.test(id) ? await Promise.all([getReceipt(id), getVoidInfo(id)]) : [null, null];

  if (!doc) return <EmptyState title={t("notFound")} description={t("notFoundHint")} />;

  const [payment, packages] = await Promise.all([getReceiptPayment(doc.order_id), getReceiptPackages(doc.order_id)]);

  const isVoid = doc.status === "void";
  const voidPending = !isVoid && !!voidInfo?.requestedAt;
  const showPending = isStaff && voidPending && !!voidInfo;
  const requester = voidInfo?.requestedBy ?? tAudit("unknownUser");
  const ownRequest = isAdmin && voidInfo?.requested_by_id === me.id;

  let description: string;
  if (isVoid) {
    const when = voidInfo?.voidedAt ? formatThaiDateTimeText(voidInfo.voidedAt) : formatThaiDay(doc.issued_at);
    const reason = voidInfo?.reason ?? t("dash");
    description = voidInfo?.voidedBy
      ? tv("voidedHint", { when, requester, name: voidInfo.voidedBy, reason })
      : tv("voidedHintNoName", { when, reason });
  } else if (showPending) {
    description = ownRequest ? tv("pendingOwn") : isAdmin ? tv("pendingAdmin", { name: requester }) : tv("pendingStaff");
  } else {
    description = t("issuedHint");
  }

  let actions: React.ReactNode = null;
  if (!isVoid && showPending && isAdmin) {
    actions = <VoidReviewActions documentId={doc.id} docNo={doc.doc_no} ownRequest={ownRequest} size="lg" />;
  } else if (!isVoid) {
    actions = (
      <>
        {isStaff && !voidPending ? <RequestVoidDialog documentId={doc.id} docNo={doc.doc_no} /> : null}
        <PrintReceiptButton label={t("print")} />
      </>
    );
  }

  const back = isStaff ? { href: "/staff/payments", label: t("back") } : { href: "/portal", label: t("backPortal") };
  const stamp =
    isVoid && voidInfo ? { date: formatThaiDay(voidInfo.voidedAt ?? doc.issued_at), name: voidInfo.voidedBy } : null;

  return (
    <>
      <style>{PRINT_CSS}</style>
      <Link
        href={back.href}
        className="mb-6 inline-flex w-fit items-center gap-1 rounded-sm text-meta font-medium text-muted-foreground hover:text-foreground print:hidden"
      >
        <ChevronLeft className="size-[18px]" aria-hidden />
        {back.label}
      </Link>
      <PageHeader
        className="print:hidden"
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {t("pageTitle", { docNo: doc.doc_no })}
            {isVoid ? (
              <StatusPill tone="danger" className="font-sans">
                {tv("stamp")}
              </StatusPill>
            ) : showPending ? (
              <StatusPill tone="warn" className="font-sans">
                {tv("pendingPill")}
              </StatusPill>
            ) : null}
          </span>
        }
        description={description}
        actions={actions}
      />
      <div
        className={cn(
          "flex flex-col items-center gap-6 py-2 xl:flex-row xl:items-start print:block print:py-0",
          showPending ? "xl:justify-start" : "xl:justify-center",
        )}
      >
        <ReceiptDocument doc={doc} payment={payment} packages={packages} stamp={stamp} />
        {showPending && voidInfo ? <VoidRequestCard info={voidInfo} used={packages.used} ownRequest={ownRequest} /> : null}
      </div>
    </>
  );
}
