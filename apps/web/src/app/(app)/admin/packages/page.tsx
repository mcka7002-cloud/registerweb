import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTable, TD, TH } from "@/features/admin/components/data-table";
import { MembershipPriceDialog } from "@/features/admin/components/membership-price-form";
import { TemplateDialog } from "@/features/admin/components/template-dialog";
import { formatPrice } from "@/features/admin/format";
import { getMembershipPrices, listBranches, listTemplates } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth";
import { cn } from "@/lib/utils";

/** แพ็กเกจและราคา (Figma D5): membership prices card and the package table; price edits confirm first (D5b). */
export default async function PackagesPage() {
  await requireRole("admin");
  const [t, tc, templates, branchRows, membership] = await Promise.all([
    getTranslations("admin.packages"),
    getTranslations(),
    listTemplates(),
    listBranches(),
    getMembershipPrices(),
  ]);
  const branches = branchRows.map(({ id, code, name }) => ({ id, code, name }));
  const branchName = (id: string | null) => (id ? (branches.find((b) => b.id === id)?.name ?? "–") : t("allBranches"));
  // Same name as on every other page (vocabulary table); the stored name is edited in the dialog.
  const label = (p: { sessions: number | null; duration_days: number }) =>
    p.sessions == null
      ? tc("package.labelUnlimited", { days: p.duration_days })
      : tc("package.label", { sessions: p.sessions, days: p.duration_days });
  // "ราคารวม VAT แล้ว" only when some branch charges VAT and every one that does has VAT-inclusive prices.
  const vatIncluded =
    branchRows.some((b) => b.vat_enabled) && branchRows.every((b) => !b.vat_enabled || b.vat_inclusive);

  return (
    <>
      <PageHeader
        title={t("title")}
        description={vatIncluded ? t("descriptionVat") : t("description")}
        actions={
          <TemplateDialog branches={branches} vatIncluded={vatIncluded} trigger={<Button size="lg">{t("add")}</Button>} />
        }
      />
      <div className="grid gap-6">
        <Card className="flex-col gap-6 p-6 md:flex-row md:items-center">
          <div className="grid flex-1 gap-0.5">
            <h2 className="font-sans text-[1.0625rem] font-semibold">{t("membership")}</h2>
            <p className="text-meta text-muted-foreground">{t("membershipHint")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-6 md:gap-0">
            <div className="grid whitespace-nowrap md:px-6">
              <span className="text-meta text-muted-foreground">{t("membershipNewShort")}</span>
              <span className="font-heading text-2xl leading-[1.35]">
                {t("baht", { amount: formatPrice(membership.membership_new) })}
              </span>
            </div>
            <div className="grid whitespace-nowrap md:px-6">
              <span className="text-meta text-muted-foreground">{t("membershipRenewalShort")}</span>
              <span className="font-heading text-2xl leading-[1.35]">
                {t("baht", { amount: formatPrice(membership.membership_renewal) })}
              </span>
            </div>
          </div>
          <div>
            <MembershipPriceDialog initial={membership} />
          </div>
        </Card>

        <section className="grid gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="flex-1 font-sans text-[1.0625rem] font-semibold">{t("templates")}</h2>
            <p className="text-meta text-muted-foreground">{t("templatesHint")}</p>
          </div>
          {templates.length === 0 ? (
            <EmptyState title={t("empty")} />
          ) : (
            <DataTable>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className={TH}>{t("name")}</TableHead>
                  <TableHead className={cn(TH, "w-[126px] text-right")}>{t("price")}</TableHead>
                  <TableHead className={cn(TH, "w-[116px] text-right")}>{t("sessions")}</TableHead>
                  <TableHead className={cn(TH, "w-[106px] text-right")}>{t("duration")}</TableHead>
                  <TableHead className={cn(TH, "w-[106px] text-right")}>{t("makeupAllowed")}</TableHead>
                  <TableHead className={cn(TH, "w-[126px]")}>{t("branch")}</TableHead>
                  <TableHead className={cn(TH, "w-[116px]")}>{t("status")}</TableHead>
                  <TableHead className={cn(TH, "w-[80px]")}>
                    <span className="sr-only">{tc("actions.edit")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className={cn(TD, "font-medium whitespace-normal")}>{label(p)}</TableCell>
                    <TableCell className={cn(TD, "text-right font-medium tabular-nums")}>{formatPrice(p.price)}</TableCell>
                    <TableCell className={cn(TD, "text-right tabular-nums")}>{p.sessions ?? t("unlimited")}</TableCell>
                    <TableCell className={cn(TD, "text-right text-muted-foreground")}>
                      {t("days", { count: p.duration_days })}
                    </TableCell>
                    <TableCell className={cn(TD, "text-right text-muted-foreground tabular-nums")}>
                      {p.makeup_allowed > 0 ? p.makeup_allowed : t("none")}
                    </TableCell>
                    <TableCell className={cn(TD, "text-muted-foreground")}>{branchName(p.branch_id)}</TableCell>
                    <TableCell className={TD}>
                      <StatusPill tone={p.is_active ? "ok" : "neutral"}>{p.is_active ? t("active") : t("inactive")}</StatusPill>
                    </TableCell>
                    <TableCell className={TD}>
                      <TemplateDialog
                        template={p}
                        branches={branches}
                        vatIncluded={vatIncluded}
                        trigger={
                          <Button variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
                            {tc("actions.edit")}
                          </Button>
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </DataTable>
          )}
        </section>
      </div>
    </>
  );
}
