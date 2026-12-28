import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { HolidayPlanner } from "@/features/admin/components/holiday-planner";
import { listBranchOptions, listHolidays } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth";
import { todayInBangkok } from "@/lib/utils";

/** วันหยุด: tick days of this year or the next, see what they close, then confirm. */
export default async function HolidaysPage() {
  await requireRole("admin");
  const t = await getTranslations("admin.holidays");
  const today = todayInBangkok();
  const [branches, holidays] = await Promise.all([listBranchOptions(), listHolidays(`${today.slice(0, 4)}-01-01`)]);

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <HolidayPlanner branches={branches} holidays={holidays} today={today} />
    </>
  );
}
