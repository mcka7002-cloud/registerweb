import { getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight, CircleAlert } from "lucide-react";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea, QueryForm, QueryLink } from "@/components/pending-nav";
import { DateField } from "@/components/ui/date-field";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { StatusPill } from "@/components/ui/status-pill";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTable, TD, TH } from "@/features/admin/components/data-table";
import { listBranchOptions } from "@/features/admin/queries";
import { AUDIT_ACTIONS, auditHref, parseAuditFilters } from "@/features/control/audit";
import { actionText } from "@/features/control/audit-text";
import { AuditDetails } from "@/features/control/components/audit-details";
import { formatThaiDateTime } from "@/features/control/format";
import { listAuditLogs } from "@/features/control/queries";
import { requireRole } from "@/lib/auth";
import { cn } from "@/lib/utils";

// Native select (GET form, works without JS) drawn like the RW Field box: 48 px, radius 12, 16 px text.
const SELECT_CLASS =
  "h-12 w-full rounded-md border border-input bg-card px-3.5 text-body text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

/** ประวัติการแก้ไข (Figma A1): who did what, when and why, with old and new values of settings and student edits. */
export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole("admin");
  const filters = parseAuditFilters(await searchParams);
  const badRange = filters.from > filters.to;
  const [t, tRoot, branches, { rows, hasNext, names }] = await Promise.all([
    getTranslations("control.audit"),
    getTranslations(),
    listBranchOptions(),
    badRange ? { rows: [], hasNext: false, names: new Map<string, string>() } : listAuditLogs(filters),
  ]);

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />

      <QueryForm
        key={JSON.stringify(filters)}
        action="/admin/audit"
        className="mb-6 grid gap-4 rounded-2xl border bg-card p-6 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto] xl:items-end"
      >
        <Field label={t("from")} htmlFor="from">
          <DateField key={filters.from} id="from" name="from" defaultValue={filters.from} />
        </Field>
        <Field label={t("to")} htmlFor="to">
          <DateField key={filters.to} id="to" name="to" defaultValue={filters.to} />
        </Field>
        <Field label={t("branch")} htmlFor="branch">
          <select id="branch" name="branch" defaultValue={filters.branch ?? ""} className={SELECT_CLASS}>
            <option value="">{t("allBranches")}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("action")} htmlFor="action">
          <select id="action" name="action" defaultValue={filters.action ?? ""} className={SELECT_CLASS}>
            <option value="">{t("allActions")}</option>
            {AUDIT_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {t(`actions.${a}`)}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex gap-2">
          <Button type="submit" size="lg">
            {t("filter")}
          </Button>
          <Button asChild variant="ghost" size="lg">
            <QueryLink href="/admin/audit">{t("reset")}</QueryLink>
          </Button>
        </div>
      </QueryForm>

      <PendingArea fallback={<PageSkeleton kind="panel" />}>
        {badRange ? (
          <p role="alert" className="mb-6 flex items-start gap-2.5 rounded-md bg-primary-soft p-3.5 text-label font-semibold text-primary">
            <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            {t("badRange")}
          </p>
        ) : null}

        {rows.length === 0 ? (
          <EmptyState title={t("empty")} description={t("emptyHint")} />
        ) : (
          <DataTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className={TH}>{t("time")}</TableHead>
                <TableHead className={TH}>{t("branch")}</TableHead>
                <TableHead className={TH}>{t("who")}</TableHead>
                <TableHead className={TH}>{t("action")}</TableHead>
                <TableHead className={TH}>{t("details")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className="align-top">
                  <TableCell className={cn(TD, "tabular-nums text-muted-foreground")}>{formatThaiDateTime(r.created_at)}</TableCell>
                  <TableCell className={cn(TD, "text-muted-foreground")}>{r.branch ?? t("allBranches")}</TableCell>
                  <TableCell className={TD}>{r.actor ?? (r.actor_id ? t("unknownUser") : t("system"))}</TableCell>
                  <TableCell className={TD}>
                    <StatusPill tone="neutral">{actionText(tRoot, r)}</StatusPill>
                  </TableCell>
                  <TableCell className={cn(TD, "min-w-56 whitespace-normal")}>
                    <AuditDetails row={r} names={names} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </DataTable>
        )}

        {filters.page > 1 || hasNext ? (
          <nav className="mt-6 flex items-center justify-between gap-2">
            {filters.page > 1 ? (
              <Button asChild variant="outline">
                <QueryLink href={auditHref(filters, filters.page - 1)}>
                  <ChevronLeft /> {t("prev")}
                </QueryLink>
              </Button>
            ) : (
              <span />
            )}
            <span className="text-meta text-muted-foreground">{t("page", { page: filters.page })}</span>
            {hasNext ? (
              <Button asChild variant="outline">
                <QueryLink href={auditHref(filters, filters.page + 1)}>
                  {t("next")} <ChevronRight />
                </QueryLink>
              </Button>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </PendingArea>
    </>
  );
}
