import { getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/brand";
import type { getReceipt } from "@/features/sales/queries";
import { formatBaht, formatThaiDate, formatThaiDateTimeText } from "@/lib/utils";
import { bahtText } from "../baht-text";
import { formatThaiDay, formatThaiDayRange } from "../format";
import type { ReceiptPackages, ReceiptPayment } from "../receipt";
import { sellerLines } from "../seller";

export type Receipt = NonNullable<Awaited<ReturnType<typeof getReceipt>>>;

/** "ยกเลิกแล้ว" stamp data for a void receipt. */
export interface ReceiptStamp {
  date: string;
  name: string | null;
}

/**
 * The A4 receipt sheet (Figma D6, D6e): 794 px wide on paper, wordmark, the seller stored on the receipt, customer,
 * items, VAT split, total in words, วันที่ชำระ and who received it. A void receipt gets the "ยกเลิกแล้ว" stamp (D6d), in print too.
 */
export async function ReceiptDocument({
  doc,
  payment,
  packages,
  stamp,
}: {
  doc: Receipt;
  payment: ReceiptPayment;
  packages: ReceiptPackages;
  stamp: ReceiptStamp | null;
}) {
  const [t, tc, tv, tApp] = await Promise.all([
    getTranslations("receipt"),
    getTranslations("package"),
    getTranslations("control.void"),
    getTranslations("app"),
  ]);

  const title = doc.doc_type === "tax_invoice" ? t("taxInvoice") : doc.vat_rate > 0 ? t("titleVat") : t("title");
  const students = [...new Map(doc.items.filter((i) => i.student).map((i) => [i.student!.code, i.student!])).values()];

  function itemText(item: Receipt["items"][number]): string {
    const pkg = packages.byItem.get(item.id);
    if (!pkg) return item.description;
    const label =
      pkg.sessions == null
        ? tc("labelUnlimited", { days: pkg.days })
        : tc("label", { sessions: pkg.sessions, days: pkg.days });
    return pkg.startsOn && pkg.expiresOn
      ? t("itemPackage", { label, range: formatThaiDayRange(pkg.startsOn, pkg.expiresOn) })
      : label;
  }

  const seller = sellerLines(doc);
  const office = seller.branchKind === "head" ? t("headOffice") : seller.branchCode ? t("branchNo", { code: seller.branchCode }) : null;
  const brandLine = (
    <>
      {seller.branch ? t("sellerName", { branch: seller.branch }) : t("brand")}
      {office ? <span className="whitespace-nowrap"> ({office})</span> : null}
    </>
  );

  const paidWith = payment.method
    ? t(payment.withSlip ? "paidWithSlip" : "paidWith", { method: t(`methods.${payment.method}`) })
    : null;
  const receivedLine = payment.receivedBy
    ? payment.confirmedAt
      ? t("receivedAt", { name: payment.receivedBy, when: formatThaiDateTimeText(payment.confirmedAt) })
      : payment.receivedBy
    : payment.confirmedAt
      ? t("confirmedAt", { when: formatThaiDateTimeText(payment.confirmedAt) })
      : null;

  return (
    <article className="receipt-sheet relative flex w-full max-w-[794px] flex-col gap-7 bg-card px-5 py-8 text-foreground shadow-md shadow-foreground/8 sm:px-14 sm:pt-14 sm:pb-12 print:max-w-none print:p-0 print:shadow-none">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
        <BrandLogo alt={tApp("logoAlt")} className="h-[59px] w-auto self-start" />
        <div className="grid flex-1 gap-0.5 sm:text-right">
          <h2 className="text-xl leading-[1.35]">{title}</h2>
          <p className="text-meta font-medium">{t("docNo", { docNo: doc.doc_no })}</p>
          <p className="text-meta text-muted-foreground">{t("date", { date: formatThaiDay(doc.issued_at) })}</p>
        </div>
      </header>

      <section className="grid gap-6 sm:grid-cols-2 sm:gap-8">
        <div className="grid content-start gap-0.5">
          <p className="text-meta text-muted-foreground">{t("seller")}</p>
          <p className="text-label font-semibold">{seller.name ?? brandLine}</p>
          {seller.name ? <p className="text-meta text-muted-foreground">{brandLine}</p> : null}
          {seller.address ? <p className="text-meta text-muted-foreground">{seller.address}</p> : null}
          {seller.taxId ? <p className="text-meta text-muted-foreground">{t("taxId", { taxId: seller.taxId })}</p> : null}
        </div>
        <div className="grid content-start gap-0.5">
          <p className="text-meta text-muted-foreground">{t("customer")}</p>
          <p className="text-label font-semibold">{doc.customer_name}</p>
          {students.length > 0 ? (
            <p className="text-meta text-muted-foreground">
              {t("students", {
                names: students.map((s) => t("studentName", { name: `${s.first_name} ${s.last_name}`, code: s.code })).join(", "),
              })}
            </p>
          ) : null}
          {doc.customer_address ? <p className="text-meta text-muted-foreground">{doc.customer_address}</p> : null}
          {doc.customer_tax_id ? (
            <p className="text-meta text-muted-foreground">{t("taxId", { taxId: doc.customer_tax_id })}</p>
          ) : null}
        </div>
      </section>

      <div className="overflow-hidden rounded-[8px] border">
        <table className="w-full border-collapse text-left">
          <thead className="bg-muted text-meta text-muted-foreground">
            <tr>
              <th className="hidden w-[68px] py-2.5 pr-2 pl-5 font-semibold sm:table-cell">{t("line")}</th>
              <th className="py-2.5 pr-2 pl-4 font-semibold sm:pl-2">{t("description")}</th>
              <th className="w-12 px-2 py-2.5 text-right font-semibold sm:w-16">{t("qty")}</th>
              <th className="w-[112px] py-2.5 pr-4 pl-2 text-right font-semibold sm:w-[146px] sm:pr-5">{t("amount")}</th>
            </tr>
          </thead>
          <tbody className="text-label">
            {doc.items.map((item, index) => (
              <tr key={item.id} className="border-t align-top first:border-t-0">
                <td className="hidden py-3.5 pr-2 pl-5 tabular-nums sm:table-cell">{index + 1}</td>
                <td className="py-3.5 pr-2 pl-4 font-medium sm:pl-2">
                  {itemText(item)}
                  {item.qty > 1 ? (
                    <span className="block text-meta font-normal text-muted-foreground">
                      {t("unitPrice", { price: formatBaht(item.unit_price) })}
                    </span>
                  ) : null}
                  {item.discount > 0 ? (
                    <span className="block text-meta font-normal text-muted-foreground">
                      {t("discount", { amount: formatBaht(item.discount) })}
                    </span>
                  ) : null}
                </td>
                <td className="px-2 py-3.5 text-right tabular-nums">{item.qty}</td>
                <td className="py-3.5 pr-4 pl-2 text-right font-medium tabular-nums sm:pr-5">{formatBaht(item.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <dl className="grid w-full max-w-[300px] text-meta">
          {doc.vat_rate > 0 ? (
            <>
              <div className="flex gap-3 py-1.5">
                <dt className="flex-1 text-muted-foreground">{t("net")}</dt>
                <dd className="font-medium tabular-nums">{formatBaht(doc.subtotal)}</dd>
              </div>
              <div className="flex gap-3 py-1.5">
                <dt className="flex-1 text-muted-foreground">{t("vat", { rate: doc.vat_rate })}</dt>
                <dd className="font-medium tabular-nums">{formatBaht(doc.vat_amount)}</dd>
              </div>
            </>
          ) : null}
          <div className="flex items-start gap-3 border-t border-foreground py-1.5">
            <dt className="flex-1 text-label font-semibold">{t("total")}</dt>
            <dd className="font-heading text-[1.375rem] leading-[1.35] tabular-nums">{formatBaht(doc.total)}</dd>
          </div>
          <p className="text-right text-muted-foreground">{t("amountInWords", { words: bahtText(doc.total) })}</p>
        </dl>
      </div>

      <section className="grid gap-6 border-t pt-7 text-meta sm:grid-cols-2 sm:gap-8">
        <div className="grid content-start gap-0.5">
          <p className="text-muted-foreground">{t("paidBy")}</p>
          {paidWith ? <p>{paidWith}</p> : null}
          <p>{t("paidOn", { date: formatThaiDate(doc.paid_on) })}</p>
        </div>
        {receivedLine ? (
          <div className="grid content-start gap-0.5">
            <p className="text-muted-foreground">{t("receivedBy")}</p>
            <p>{receivedLine}</p>
          </div>
        ) : null}
      </section>

      <p className="text-center text-meta text-muted-foreground">{t("footer")}</p>

      {stamp ? (
        <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
          <div className="receipt-stamp flex -rotate-12 flex-col items-center rounded-md border-[5px] border-primary px-8 py-2.5 whitespace-nowrap text-primary opacity-85">
            <span className="font-heading text-5xl leading-[1.35] sm:text-[4rem]">{tv("stamp")}</span>
            <span className="text-body font-semibold">
              {stamp.name ? tv("stampMeta", { date: stamp.date, name: stamp.name }) : stamp.date}
            </span>
          </div>
        </div>
      ) : null}
    </article>
  );
}
