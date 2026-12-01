import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ChevronLeft, CircleAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { BranchForm } from "@/features/admin/components/branch-form";
import { getBranch } from "@/features/admin/queries";
import { taxIdMissing } from "@/features/admin/tax-id";
import { formatThaiDay } from "@/features/control/format";
import { requireRole } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** ข้อมูลสาขาสำหรับใบเสร็จ (Figma D7): one branch's receipt, VAT and payment details. */
export default async function BranchPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  const branch = UUID.test(id) ? await getBranch(id) : null;
  if (!branch) notFound();
  const t = await getTranslations("admin.branches");
  const { updated_at, ...row } = branch;

  return (
    <>
      <Link
        href="/admin/branches"
        className="mb-6 inline-flex w-fit items-center gap-1 rounded-sm text-meta font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-[18px]" aria-hidden />
        {t("back")}
      </Link>
      <PageHeader title={t("formTitle")} description={t("formDescription")} />
      {taxIdMissing(branch.tax_id) ? (
        <div role="status" className="mb-6 flex items-start gap-2.5 rounded-md border border-primary bg-primary-soft p-4">
          <CircleAlert className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div className="grid gap-0.5">
            <p className="text-label font-semibold text-primary">{t("bannerTitle", { name: branch.name })}</p>
            <p className="text-meta text-foreground">{t("bannerBody")}</p>
          </div>
        </div>
      ) : null}
      {/* key: a saved change re-seeds the form from the server */}
      <BranchForm key={updated_at ?? "new"} branch={row} savedAt={updated_at ? formatThaiDay(updated_at) : null} />
    </>
  );
}
