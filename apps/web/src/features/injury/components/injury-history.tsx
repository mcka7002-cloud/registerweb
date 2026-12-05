import { getTranslations } from "next-intl/server";
import { Bandage } from "lucide-react";
import { Card } from "@/components/ui/card";
import { timeRange } from "@/lib/class-label";
import { callee } from "../format";
import { getStudentForInjury, listStudentInjuries } from "../queries";
import { clockText, dayClockText, occurredText } from "../texts";

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-meta text-muted-foreground">{label}</dt>
      <dd className="text-label break-words">{children}</dd>
    </div>
  );
}

/**
 * M11 "บันทึกการบาดเจ็บ" on the parent's history page (Figma 344:2504): every record of the child, newest first, with the
 * class, what happened, the care, helpers, the call and who wrote it. No edit history for parents. Nothing without records.
 */
export async function InjuryHistory({ studentId }: { studentId: string }) {
  const records = await listStudentInjuries(studentId);
  if (records.length === 0) return null;
  const [t, tc, student] = await Promise.all([getTranslations("injury"), getTranslations(), getStudentForInjury(studentId)]);
  const who = callee(t, student?.contact ?? null);

  return (
    <section id="injuries" className="grid scroll-mt-20 gap-3" aria-labelledby="injuries-title">
      <h2 id="injuries-title" className="text-card-title font-semibold">
        {t("parentHistory.title")}
      </h2>
      {records.map((r) => (
        <Card key={r.id} className="gap-3 p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-warning text-warning-foreground" aria-hidden>
              <Bandage className="size-5" />
            </span>
            <div className="grid min-w-0 flex-1">
              <p className="text-label font-semibold">{occurredText(t, r.occurred_at)}</p>
              <p className="text-meta text-muted-foreground">
                {r.class_type && r.class_starts_at && r.class_ends_at
                  ? t("parentHistory.classLine", {
                      type: tc(`classType.${r.class_type}`),
                      time: timeRange(tc, r.class_starts_at, r.class_ends_at),
                      branch: r.branch_name,
                    })
                  : r.branch_name}
              </p>
            </div>
          </div>
          <dl className="grid gap-2.5">
            <Item label={t("fields.whatHappened")}>{r.what_happened}</Item>
            <Item label={t("fields.careGiven")}>{r.care_given}</Item>
            {r.helpers ? <Item label={t("parentHistory.helpers")}>{r.helpers}</Item> : null}
            <Item label={t("parentHistory.informed")}>
              {r.parent_informed_at
                ? t("parentHistory.informedValue", { who, time: clockText(t, r.parent_informed_at, r.occurred_at) })
                : t("parentHistory.notInformed")}
            </Item>
          </dl>
          <p className="text-help text-muted-foreground">
            {[
              r.created_by_name ? t("card.by", { name: r.created_by_name }) : null,
              r.updated_at ? t("parentHistory.updated", { when: dayClockText(t, r.updated_at) }) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </Card>
      ))}
    </section>
  );
}
