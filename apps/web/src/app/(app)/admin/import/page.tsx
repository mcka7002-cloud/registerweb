import { getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea } from "@/components/pending-nav";
import { Button } from "@/components/ui/button";
import { BranchPicker } from "@/features/admin/components/branch-picker";
import { listBranchOptions } from "@/features/admin/queries";
import { ImportForm } from "@/features/import/components/import-form";
import { listCarryPackages } from "@/features/import/queries";
import { requireRole } from "@/lib/auth";

const TIPS = ["required", "nameEn", "date", "belt", "code", "guardian"] as const;
const CARRY_COLUMNS = ["exam_count", "package", "sessions_left", "package_expires_on"] as const;

/** นำเข้านักเรียน (owner only): download the form → pick the file → check → import (D5 look). */
export default async function ImportPage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  await requireRole("admin");
  const t = await getTranslations("import");
  const branches = await listBranchOptions();
  if (branches.length === 0) {
    return (
      <>
        <PageHeader title={t("title")} />
        <EmptyState title={t("noBranch")} />
      </>
    );
  }

  const { branch } = await searchParams;
  const current = branches.find((b) => b.id === branch) ?? branches[0];
  const branchId = current.id;
  const packages = await listCarryPackages(branchId);

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<BranchPicker branches={branches} value={branchId} label={t("branch")} />}
      />
      <PendingArea fallback={<PageSkeleton kind="panel" />}>
        <div className="grid gap-6">
          <section className="grid gap-3.5 rounded-2xl border bg-card p-6">
            <h2 className="font-sans text-[1.0625rem] font-semibold">{t("step1")}</h2>
            <div>
              <Button asChild variant="outline" size="lg">
                <a href="/templates/students-import.csv" download="แบบฟอร์มนำเข้านักเรียน.csv">
                  <Download aria-hidden />
                  {t("download")}
                </a>
              </Button>
            </div>
            <p className="rounded-md bg-muted px-4 py-3 text-label">{t("howTo")}</p>
            <ul className="grid list-disc gap-1 pl-5 text-meta text-muted-foreground">
              {TIPS.map((k) => (
                <li key={k}>{t(`tips.${k}`)}</li>
              ))}
            </ul>

            <div className="grid gap-3 border-t pt-4">
              <div className="grid gap-1">
                <h3 className="font-sans text-label font-semibold">{t("carry.title")}</h3>
                <p className="text-meta text-muted-foreground">{t("carry.lead")}</p>
              </div>
              <dl className="grid gap-x-4 gap-y-2 text-meta sm:grid-cols-[auto_minmax(0,1fr)]">
                {CARRY_COLUMNS.map((c) => (
                  <div key={c} className="contents">
                    {/* the column header as it is written in the file */}
                    <dt className="font-mono font-medium">{c}</dt>
                    <dd className="text-muted-foreground max-sm:mb-1">{t(`carry.${c}`)}</dd>
                  </div>
                ))}
              </dl>
              {packages.length > 0 ? (
                <div className="grid gap-2">
                  <p className="text-meta font-medium">{t("carry.names", { branch: current.name })}</p>
                  <ul className="flex flex-wrap gap-2">
                    {packages.map((p) => (
                      <li key={p.id} className="rounded-full bg-muted px-3 py-1 text-meta">
                        {p.name}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-meta font-medium">{t("carry.noPackages", { branch: current.name })}</p>
              )}
            </div>
          </section>
          {/* key: switching branch starts over */}
          <ImportForm key={branchId} branchId={branchId} />
        </div>
      </PendingArea>
    </>
  );
}
