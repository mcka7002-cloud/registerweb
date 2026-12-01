import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SegmentedLinks } from "@/components/ui/segmented";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ReviewWorkspace, type QueueOrder } from "@/features/payments/components/review-workspace";
import { getTodayTakings, listRecentRejected } from "@/features/payments/queries";
import { getReviewedToday, listReviewQueue } from "@/features/payments/review-queries";
import { formatThaiDateTime } from "@/features/students/format";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { formatBaht, todayInBangkok } from "@/lib/utils";

const TABS = ["pending", "today", "rejected"] as const;
type Tab = (typeof TABS)[number];

const time = new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
const shortDate = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

/** D1 · ตรวจการชำระเงิน (with D1b–D1e): today's takings in the header, tabs รอตรวจ / รับเงินวันนี้ / ปฏิเสธล่าสุด. */
export default async function StaffPaymentsPage({ searchParams }: { searchParams: Promise<{ tab?: string; order?: string }> }) {
  const me = await requireRole(...STAFF_ROLES);
  const { tab: rawTab, order } = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(rawTab ?? "") ? (rawTab as Tab) : "pending";

  const [t, tApp, queue, takings, reviewed, rejected] = await Promise.all([
    getTranslations("cashier"),
    getTranslations("app"),
    listReviewQueue(),
    getTodayTakings(),
    tab === "pending" ? getReviewedToday() : Promise.resolve({ approved: 0, approvedTotal: 0, rejected: 0 }),
    tab === "rejected" ? listRecentRejected() : Promise.resolve([]),
  ]);
  const seesBranch = me.role !== "teacher";

  const today = todayInBangkok();
  const yesterday = todayInBangkok(new Date(Date.now() - 86_400_000));
  const orders: QueueOrder[] = queue.map((o) => {
    const created = new Date(o.created_at);
    const day = todayInBangkok(created);
    return {
      ...o,
      when: day === today ? time.format(created) : day === yesterday ? t("queue.yesterday") : shortDate.format(created),
      sentAt: formatThaiDateTime(o.created_at),
    };
  });

  const summaryLine = [
    ...takings.byMethod.filter((m) => m.total > 0).map((m) => `${t(`methods.${m.method}`)} ${formatBaht(m.total)}`),
    t("summary.count", { count: takings.payments.length }),
    seesBranch ? null : t("summary.mine"),
  ]
    .filter(Boolean)
    .join(" · ");

  const href = (k: Tab) => (k === "pending" ? "/staff/payments" : `/staff/payments?tab=${k}`);

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        className="mb-6"
        actions={
          <div className="flex flex-col rounded-lg border bg-card px-4 py-2.5 whitespace-nowrap">
            <p className="text-meta text-muted-foreground">{t("summary.title")}</p>
            <p className="font-heading text-xl font-medium tabular-nums">{t("summary.amount", { amount: formatBaht(takings.grandTotal) })}</p>
            <p className="text-meta text-muted-foreground">{summaryLine}</p>
          </div>
        }
      />

      <SegmentedLinks
        aria-label={t("tabs.label")}
        className="mb-6"
        items={TABS.map((k) => ({
          href: href(k),
          active: k === tab,
          label: k === "pending" ? t("tabs.pending", { count: queue.length }) : t(`tabs.${k}`),
        }))}
      />

      {tab === "pending" ? (
        <ReviewWorkspace orders={orders} selectedId={order ?? null} reviewed={reviewed} schoolName={tApp("logoAlt")} />
      ) : null}

      {tab === "today" ? (
        <section aria-labelledby="today-title" className="grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="today-title" className="text-[length:var(--text-card)] font-semibold">
              {t("today.title")}
            </h2>
            <p className="text-meta text-muted-foreground">{seesBranch ? t("today.branch") : t("today.mine")}</p>
          </div>
          {takings.payments.length === 0 ? (
            <p className="rounded-2xl border bg-card p-6 text-center text-label text-muted-foreground">{t("today.empty")}</p>
          ) : (
            <div className="overflow-hidden rounded-2xl border bg-card">
              <Table className="text-label">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-auto px-5 py-2.5 text-meta font-semibold text-muted-foreground">{t("today.time")}</TableHead>
                    <TableHead className="h-auto px-5 py-2.5 text-meta font-semibold text-muted-foreground">{t("today.docNo")}</TableHead>
                    <TableHead className="h-auto px-5 py-2.5 text-meta font-semibold text-muted-foreground">{t("today.student")}</TableHead>
                    <TableHead className="h-auto px-5 py-2.5 text-meta font-semibold text-muted-foreground">{t("today.method")}</TableHead>
                    <TableHead className="h-auto px-5 py-2.5 text-right text-meta font-semibold text-muted-foreground">{t("today.amount")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {takings.payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="px-5 py-3.5 text-muted-foreground tabular-nums">{time.format(new Date(p.paid_at))}</TableCell>
                      <TableCell className="px-5 py-3.5">
                        {p.documentId ? (
                          <Link href={`/receipts/${p.documentId}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                            {p.docNo}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="px-5 py-3.5 whitespace-normal">{p.students.join(", ") || "—"}</TableCell>
                      <TableCell className="px-5 py-3.5 text-muted-foreground">{t(`methods.${p.method}`)}</TableCell>
                      <TableCell className="px-5 py-3.5 text-right font-medium tabular-nums">{formatBaht(p.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter className="bg-muted">
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={4} className="px-5 py-3 font-semibold">
                      {t("today.grandTotal")}
                      <span className="ml-3 font-normal text-muted-foreground">
                        {takings.byMethod
                          .filter((m) => m.total > 0)
                          .map((m) => `${t(`methods.${m.method}`)} ${formatBaht(m.total)}`)
                          .join(" · ")}
                      </span>
                    </TableCell>
                    <TableCell className="px-5 py-3 text-right font-heading text-xl font-medium tabular-nums">{formatBaht(takings.grandTotal)}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          )}
        </section>
      ) : null}

      {tab === "rejected" ? (
        <section aria-labelledby="rejected-title" className="grid gap-3">
          <h2 id="rejected-title" className="text-[length:var(--text-card)] font-semibold">
            {t("rejectedList.title")}
          </h2>
          {rejected.length === 0 ? (
            <p className="rounded-2xl border bg-card p-6 text-center text-label text-muted-foreground">{t("rejectedList.empty")}</p>
          ) : (
            <div className="overflow-hidden rounded-2xl border bg-card">
              <Table className="text-label">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-auto px-5 py-2.5 text-meta font-semibold text-muted-foreground">{t("rejectedList.when")}</TableHead>
                    <TableHead className="h-auto px-5 py-2.5 text-meta font-semibold text-muted-foreground">{t("rejectedList.student")}</TableHead>
                    <TableHead className="h-auto px-5 py-2.5 text-meta font-semibold text-muted-foreground">{t("rejectedList.reason")}</TableHead>
                    <TableHead className="h-auto px-5 py-2.5 text-right text-meta font-semibold text-muted-foreground">{t("rejectedList.amount")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rejected.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="px-5 py-3.5 text-muted-foreground">{r.reviewed_at ? formatThaiDateTime(r.reviewed_at) : "—"}</TableCell>
                      <TableCell className="px-5 py-3.5 whitespace-normal">{r.students.join(", ") || "—"}</TableCell>
                      <TableCell className="px-5 py-3.5 whitespace-normal">{r.reason ?? "—"}</TableCell>
                      <TableCell className="px-5 py-3.5 text-right font-medium tabular-nums">{formatBaht(r.total)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      ) : null}
    </>
  );
}
