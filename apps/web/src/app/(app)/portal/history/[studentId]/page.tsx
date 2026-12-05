import Link from "next/link";
import { ChevronRight, UserX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { FocusHeader } from "@/components/focus-header";
import { Card } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { InjuryHistory } from "@/features/injury/components/injury-history";
import { packageLabel } from "@/features/portal/components/student-card";
import { formatClassDay, hhmm } from "@/features/portal/format";
import { listStudentReceipts, loadPortal } from "@/features/portal/queries";
import { requireRole } from "@/lib/auth";
import { formatBaht, formatThaiDate, todayInBangkok } from "@/lib/utils";

/**
 * "ประวัติการเรียนและใบเสร็จ" behind the link on M2: active packages, recent attendance and receipts. Not drawn in
 * Figma; it keeps what the old "ดูรายละเอียด" panel showed and adds the receipts the parent can open.
 */
export default async function PortalHistoryPage({ params }: { params: Promise<{ studentId: string }> }) {
  const me = await requireRole("customer");
  const { studentId } = await params;
  const t = await getTranslations("portal");
  const students = await loadPortal(me.id);
  const s = students.find((x) => x.id === studentId);

  if (!s) {
    return (
      <>
        <FocusHeader title={t("history.title")} backHref="/portal" />
        <EmptyState icon={UserX} title={t("history.notFound")} description={t("history.notFoundHint")} />
      </>
    );
  }

  const receipts = await listStudentReceipts(s.id);
  const labels = await Promise.all(s.packages.map((p) => packageLabel(p)));

  return (
    <>
      <FocusHeader title={t("history.title")} backHref={`/portal?s=${s.id}`} />
      <div className="flex flex-col gap-4 pb-2">
        <p className="text-label text-muted-foreground">
          {s.fullName} · {t("code", { code: s.code })}
        </p>
        <InjuryHistory studentId={s.id} />
  
        <Card className="gap-2 p-5">
          <h2 className="font-sans text-[1.0625rem] font-semibold">{t("packages.title")}</h2>
          {s.packages.length === 0 ? (
            <p className="py-2 text-label text-muted-foreground">{t("packages.empty")}</p>
          ) : (
            <ul className="flex flex-col">
              {s.packages.map((p, n) => (
                <li key={p.id} className="flex items-start gap-3 border-b py-3 last:border-b-0">
                  <span className="grid min-w-0 flex-1">
                    <span className="text-label font-medium">{labels[n]}</span>
                    <span className="text-meta text-muted-foreground">
                      {p.expiresOn
                        ? t("packages.expires", { date: formatThaiDate(p.expiresOn) })
                        : p.waiting
                          ? t("packages.waiting")
                          : t("packages.notStarted")}
                    </span>
                  </span>
                  <span className="shrink-0 text-label font-semibold">
                    {p.sessionsLeft === null ? t("packages.unlimited") : t("packages.left", { count: p.sessionsLeft })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
  
        <Card className="gap-2 p-5">
          <h2 className="font-sans text-[1.0625rem] font-semibold">{t("attendances.title")}</h2>
          {s.attendances.length === 0 ? (
            <p className="py-2 text-label text-muted-foreground">{t("attendances.empty")}</p>
          ) : (
            <ul className="flex flex-col">
              {s.attendances.map((a) => (
                <li key={a.id} className="flex items-center gap-3 border-b py-3 last:border-b-0">
                  <span className="grid min-w-0 flex-1">
                    <span className="text-label font-medium">
                      {formatClassDay(a.classDate ?? todayInBangkok(new Date(a.scannedAt)))}
                    </span>
                    {a.startsAt ? <span className="text-meta text-muted-foreground">{hhmm(a.startsAt)} น.</span> : null}
                  </span>
                  <span className="flex shrink-0 flex-wrap justify-end gap-1">
                    {a.isTrial ? <StatusPill tone="gold">{t("attendances.trial")}</StatusPill> : null}
                    {a.manual ? <StatusPill tone="neutral">{t("attendances.manual")}</StatusPill> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
  
        <Card className="gap-2 p-5">
          <h2 className="font-sans text-[1.0625rem] font-semibold">{t("history.receipts")}</h2>
          {receipts.length === 0 ? (
            <p className="py-2 text-label text-muted-foreground">{t("history.receiptsEmpty")}</p>
          ) : (
            <ul className="flex flex-col">
              {receipts.map((r) => (
                <li key={r.id} className="border-b last:border-b-0">
                  <Link
                    href={`/receipts/${r.id}`}
                    className="-mx-2 flex min-h-14 items-center gap-3 rounded-md px-2 py-3 hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
                  >
                    <span className="grid min-w-0 flex-1">
                      <span className="text-label font-medium tabular-nums">{r.docNo}</span>
                      <span className="text-meta text-muted-foreground">{t("history.receiptPaidOn", { date: formatThaiDate(r.paidOn) })}</span>
                    </span>
                    {r.voided ? <StatusPill tone="danger">{t("history.receiptVoid")}</StatusPill> : null}
                    <span className="shrink-0 text-label font-semibold tabular-nums">
                      {t("history.receiptTotal", { total: formatBaht(r.total) })}
                    </span>
                    <ChevronRight className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
