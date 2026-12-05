import { getTranslations } from "next-intl/server";
import { formatThaiDate, todayInBangkok } from "@/lib/utils";
import { listParentNotices } from "../queries";
import { NoticeCard } from "./notice-card";

/**
 * M2d "ประกาศจากสาขา…" (Figma 344:2000): live notices for the selected student's branch and the all-branch ones,
 * newest first, read through the `notices` RLS policy. Renders nothing when there are none.
 */
export async function ParentNotices({ studentId }: { studentId: string }) {
  const notices = await listParentNotices(studentId);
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
