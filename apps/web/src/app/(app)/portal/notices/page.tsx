import { getTranslations } from "next-intl/server";
import { Bell } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { NoticeCard } from "@/features/notices/components/notice-card";
import { listParentNotices } from "@/features/notices/queries";
import { requireRole } from "@/lib/auth";
import { formatThaiDate, todayInBangkok } from "@/lib/utils";

/**
 * "แจ้งเตือน" tab of the parent (MVP3b.3, not drawn in Figma): every live notice of the children's branches and of the
 * school, the important one first. The home page repeats only the important one.
 */
export default async function ParentNoticesPage() {
  await requireRole("customer");
  const [t, notices] = await Promise.all([getTranslations("notices"), listParentNotices()]);

  return (
    <div className="flex flex-col gap-4 pb-2">
      <PageHeader title={t("parent.title")} className="mb-0" />
      {notices.length === 0 ? (
        <EmptyState icon={Bell} title={t("parent.emptyTitle")} description={t("parent.emptyHint")} />
      ) : (
        <ul aria-label={t("parent.label")} className="grid gap-3">
          {notices.map((n) => (
            <li key={n.id}>
              <NoticeCard
                from={n.branchName ? t("parent.fromBranch", { branch: n.branchName }) : t("parent.fromSchool")}
                tag={n.important ? t("important") : undefined}
                body={n.body}
                date={formatThaiDate(todayInBangkok(new Date(n.createdAt)))}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
