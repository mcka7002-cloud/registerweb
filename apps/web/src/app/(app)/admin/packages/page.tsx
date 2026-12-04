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
import { classTypesByBranch, getMembershipPrices, listBranches, listTemplates, type TemplateRow } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth";
import { classTypesText, packageLabel } from "@/lib/class-label";
import { packageGroups } from "@/lib/package-groups";
import { cn } from "@/lib/utils";

/** แพ็กเกจและราคา (Figma D5c): membership prices card and the packages by class type; price edits confirm first (D5b). */
export default async function PackagesPage() {
  await requireRole("admin");
  const [t, tc, templates, branchRows, membership, typesByBranch] = await Promise.all([
    getTranslations("admin.packages"),
    getTranslations(),
    listTemplates(),
    listBranches(),
    getMembershipPrices(),
    classTypesByBranch(),
  ]);
  const branches = branchRows.map(({ id, code, name }) => ({ id, code, name }));
  // Where it can be sold now: the same rule as `branch_templates`, shown so the admin sees why a branch does not offer it.
  const soldAt = (p: TemplateRow) =>
    branches
      .filter((b) => (p.branch_id === null || p.branch_id === b.id) && p.class_types.every((x) => typesByBranch.get(b.id)?.has(x)))
      .map((b) => b.name)
      .join(" · ");
  // Same name as on every other page (vocabulary table); the stored name is edited in the dialog.
  const label = (p: TemplateRow) => packageLabel(tc, { class_types: p.class_types, sessions: p.sessions, days: p.duration_days });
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
                  <TableHead className={cn(TH, "min-w-[168px]")}>{t("name")}</TableHead>
                  <TableHead className={cn(TH, "w-[126px] text-right")}>{t("price")}</TableHead>
                  <TableHead className={cn(TH, "w-[116px] text-right")}>{t("perWeek")}</TableHead>
                  <TableHead className={cn(TH, "w-[106px] text-right max-lg:hidden")}>{t("duration")}</TableHead>
                  <TableHead className={cn(TH, "w-[106px] text-right")}>{t("makeupAllowed")}</TableHead>
                  <TableHead className={cn(TH, "w-[146px]")}>{t("soldAt")}</TableHead>
                  <TableHead className={cn(TH, "w-[116px]")}>{t("status")}</TableHead>
                  <TableHead className={cn(TH, "w-[80px]")}>
                    <span className="sr-only">{tc("actions.edit")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              {packageGroups(templates).map((g) => (
                <TableBody key={g.key}>
                  <TableRow className="bg-muted hover:bg-muted">
                    <TableHead colSpan={8} scope="colgroup" className={cn(TH, "text-label text-foreground")}>
                      {classTypesText(tc, g.types)}
                    </TableHead>
                  </TableRow>
                  {g.packages.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className={cn(TD, "font-medium whitespace-normal")}>{label(p)}</TableCell>
                      <TableCell className={cn(TD, "text-right font-medium tabular-nums")}>
                        {p.list_price ? <s className="mr-2 font-normal text-muted-foreground">{formatPrice(p.list_price)}</s> : null}
                        {formatPrice(p.price)}
                      </TableCell>
                      <TableCell className={cn(TD, "text-right tabular-nums")}>
                        {p.weekly_limit ? t("times", { count: p.weekly_limit }) : t("noLimit")}
                      </TableCell>
                      {/* the name says it too: a narrow iPad leaves it out */}
                      <TableCell className={cn(TD, "text-right text-muted-foreground max-lg:hidden")}>
                        {t("days", { count: p.duration_days })}
                      </TableCell>
                      <TableCell className={cn(TD, "text-right text-muted-foreground tabular-nums")}>
                        {p.makeup_allowed > 0 ? p.makeup_allowed : t("none")}
                      </TableCell>
                      <TableCell className={cn(TD, "whitespace-normal text-muted-foreground")}>{soldAt(p) || t("soldNowhere")}</TableCell>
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
              ))}
            </DataTable>
          )}
        </section>
      </div>
    </>
  );
}
