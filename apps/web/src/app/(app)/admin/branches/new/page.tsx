import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { BranchForm } from "@/features/admin/components/branch-form";
import { requireRole } from "@/lib/auth";

/** เพิ่มสาขาใหม่: the D7 form without a branch; saving opens the new branch's page. */
export default async function NewBranchPage() {
  await requireRole("admin");
  const t = await getTranslations("admin.branches");
  return (
    <>
      <Link
        href="/admin/branches"
        className="mb-6 inline-flex w-fit items-center gap-1 rounded-sm text-meta font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-[18px]" aria-hidden />
        {t("back")}
      </Link>
      <PageHeader title={t("newTitle")} description={t("formDescription")} />
      <BranchForm />
    </>
  );
}
