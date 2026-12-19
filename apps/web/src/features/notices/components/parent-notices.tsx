import { getTranslations } from "next-intl/server";
import { formatThaiDate, todayInBangkok } from "@/lib/utils";
import { listImportantNotices } from "../queries";
import { NoticeCard } from "./notice-card";

/**
 * M2d "ประกาศจากสาขา…" (Figma 344:2000) on the parent home: only the important notice (MVP3b.3); every notice is in
 * the "แจ้งเตือน" tab. Renders nothing when there is none.
 */
export async function ParentNotices({ studentId }: { studentId: string }) {
  const notices = await listImportantNotices(studentId);
  if (notices.length === 0) return null;
  const t = await getTranslations("notices.parent");

  return (
    <section aria-label={t("label")} className="grid gap-3">
      {notices.map((n) => (
        <NoticeCard
          key={n.id}
          from={n.branchName ? t("fromBranch", { branch: n.branchName }) : t("fromSchool")}
          body={n.body}
          date={formatThaiDate(todayInBangkok(new Date(n.createdAt)))}
        />
      ))}
    </section>
  );
}
