import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Bandage } from "lucide-react";
import { formatThaiDate } from "@/lib/utils";
import { bkkParts, callee } from "../format";
import { getStudentForInjury, listStudentInjuries } from "../queries";
import { clockText } from "../texts";

/**
 * M2d injury card on the parent's home (Figma 344:2000): the newest record of the last 7 days
 * (`student_injuries(p_recent = true)`), "<ชื่อเล่น>บาดเจ็บในคลาสเมื่อ <วันที่>", the call line and "ดูบันทึก" to the history
 * page (M11). Nothing when there is no recent record.
 */
export async function ParentInjuryCard({ studentId }: { studentId: string }) {
  const records = await listStudentInjuries(studentId, true);
  const r = records[0];
  if (!r) return null;
  const [t, student] = await Promise.all([getTranslations("injury"), getStudentForInjury(studentId)]);
  const name = student?.name ?? "";
  const date = formatThaiDate(bkkParts(r.occurred_at).date, { day: "numeric", month: "short" });

  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl bg-warning p-4">
      <Bandage className="size-[22px] shrink-0 text-warning-foreground" aria-hidden />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="text-label font-semibold text-warning-foreground">
          {r.class_date ? t("parentCard.title", { name, date }) : t("parentCard.titleNoClass", { name, date })}
        </p>
        <p className="text-meta text-foreground">
          {r.parent_informed_at
            ? t("parentCard.bodyInformed", { who: callee(t, student?.contact ?? null), time: clockText(t, r.parent_informed_at, r.occurred_at) })
            : t("parentCard.body")}
        </p>
        <Link
          href={`/portal/history/${studentId}#injuries`}
          className="-my-2.5 mt-0.5 inline-flex min-h-11 w-fit items-center rounded-sm text-label font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          {t("parentCard.view")}
        </Link>
      </div>
    </div>
  );
}
