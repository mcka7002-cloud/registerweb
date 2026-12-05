import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { FocusHeader } from "@/components/focus-header";
import { listBranchOptions } from "@/features/admin/queries";
import { OldStudentFlow } from "@/features/claim/components/old-student-form";
import { listBelts } from "@/features/claim/queries";
import { listCarryPackages } from "@/features/import/queries";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { todayInBangkok } from "@/lib/utils";

/** D10 · เพิ่มนักเรียนเก่าทีละคน (staff): name, birth date and what is left from the old system; the parent fills in the rest from the QR. */
export default async function NewOldStudentPage() {
  const me = await requireRole(...STAFF_ROLES);
  const [t, belts, all] = await Promise.all([getTranslations("claim.add"), listBelts(), listBranchOptions()]);
  // branches are readable by everyone; staff add students only at their own
  const own = me.role === "admin" ? all : all.filter((b) => me.branchIds.includes(b.id));
  const branches = await Promise.all(
    own.map(async (b) => ({ id: b.id, name: b.name, packages: await listCarryPackages(b.id) })),
  );

  return (
    <>
      <FocusHeader title={t("title")} backHref="/staff/students" desktopHidden />
      {branches.length === 0 ? (
        <EmptyState title={t("noBranch")} />
      ) : (
        <OldStudentFlow branches={branches} belts={belts} today={todayInBangkok()} />
      )}
    </>
  );
}
