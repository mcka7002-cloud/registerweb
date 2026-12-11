import { getTranslations } from "next-intl/server";
import { Megaphone } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { NoticesList } from "@/features/notices/components/notices-list";
import { PostNoticeDialog } from "@/features/notices/components/post-notice-dialog";
import { listPostBranches, listStaffNotices } from "@/features/notices/queries";
import { requireRole } from "@/lib/auth";
import { todayInBangkok } from "@/lib/utils";

/**
 * D12 · ประกาศถึงผู้ปกครอง (MVP3b #96, S-012, answer 145): admins and teachers (the manager role was merged into the
 * teacher in MVP3b.2); a parent or a kiosk is sent away by `requireRole`. The list comes from `list_notices`; "ลงประกาศ" opens D12b and "แก้ไข" opens D12c.
 */
export default async function NoticesPage() {
  const me = await requireRole("admin", "teacher");
  const [t, notices, branches] = await Promise.all([getTranslations("notices"), listStaffNotices(), listPostBranches(me)]);
  const isAdmin = me.role === "admin";
  const canPost = isAdmin || branches.length > 0;

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={canPost ? <PostNoticeDialog branches={branches} isAdmin={isAdmin} today={todayInBangkok()} /> : null}
      />
      {notices.length === 0 ? (
        <EmptyState icon={Megaphone} title={t("empty.title")} description={canPost ? t("empty.description") : undefined} />
      ) : (
        <NoticesList notices={notices} today={todayInBangkok()} />
      )}
      <p className="mt-4 text-meta text-muted-foreground">{t("footnote")}</p>
    </>
  );
}
