import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { classTypesText } from "@/lib/class-label";
import type { PortalPackage, PortalStudent } from "../queries";

/**
 * M2c (Figma 344:1856): "<ชื่อเล่น>ยังไม่ได้เลือกวันเรียน" on a warm card with the red button "เลือกวันเรียน" to
 * `/portal/schedule/<package>` (M9) and "จองทีละวัน" to M9c (answer 174). Shown while `packageNeedingDays` finds the package; the buy button turns secondary.
 */
export async function PickDaysCard({ student, pkg }: { student: PortalStudent; pkg: PortalPackage }) {
  const [t, tc] = await Promise.all([getTranslations("portal.pickDays"), getTranslations()]);
  return (
    <section aria-labelledby="pick-days-title" className="flex items-start gap-3 rounded-xl bg-warning p-4">
      <CalendarDays className="mt-0.5 size-[22px] shrink-0 text-warning-foreground" aria-hidden />
      <div className="grid min-w-0 flex-1 justify-items-start gap-1">
        <h2 id="pick-days-title" className="font-sans text-label font-semibold text-warning-foreground">
          {t("title", { name: student.nickname || student.fullName })}
        </h2>
        <p className="text-meta text-foreground">
          {t("body", { types: classTypesText(tc, pkg.classTypes), sessions: pkg.sessionsTotal ?? 0 })}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button asChild className="min-h-11">
            <Link href={`/portal/schedule/${pkg.id}`}>{t("action")}</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href={`/portal/book/${pkg.id}`}>{t("byDay")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
