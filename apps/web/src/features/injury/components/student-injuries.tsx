import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Bandage } from "lucide-react";
import { Button } from "@/components/ui/button";
import { timeRange } from "@/lib/class-label";
import { bkkParts, callee, editSteps, type EditField, type InjuryRecord, type Translate } from "../format";
import { getStudentForInjury, latestInjuryClass, listStudentInjuries } from "../queries";
import { clockText, dayClockText, occurredText } from "../texts";
import { EditHistoryDialog, type HistoryStep } from "./edit-history-dialog";
import { EditInjuryDialog } from "./edit-injury-dialog";

const FIELD_LABEL: Record<EditField, string> = {
  occurred_at: "fields.occurred",
  what_happened: "fields.whatHappened",
  care_given: "fields.careGiven",
  helpers: "fields.helpers",
  parent_informed_at: "fields.informed",
};

function historySteps(t: Translate, r: InjuryRecord): HistoryStep[] {
  const value = (field: EditField, v: string | null) => {
    if (v === null || v.trim() === "") return t("history.empty");
    if (field === "occurred_at") return occurredText(t, v);
    if (field === "parent_informed_at") return dayClockText(t, v);
    return v;
  };
  return editSteps(r, r.edits ?? []).map((s) => ({
    title: t("history.by", { name: s.edited_by_name ?? t("history.someone"), when: dayClockText(t, s.edited_at) }),
    changes: s.changes.map((c) => ({ label: t(FIELD_LABEL[c.field]), before: value(c.field, c.before), after: value(c.field, c.after) })),
  }));
}

/**
 * D3e "บันทึกการบาดเจ็บ" on the staff student page (Figma 344:2699): records newest first with the class, what happened, the
 * care, helpers, the call to the parent and who wrote it; "แก้ไข N ครั้ง ล่าสุด …" with the edit history; "แก้ไข" for the
 * writer, any teacher of the branch and admin (`can_edit`). "เพิ่มบันทึก" opens T5 for the child's latest class. Nothing without records.
 */
export async function StudentInjuries({ studentId }: { studentId: string }) {
  const records = await listStudentInjuries(studentId);
  if (records.length === 0) return null;
  const [t, tc, student, addClass] = await Promise.all([
    getTranslations("injury"),
    getTranslations(),
    getStudentForInjury(studentId),
    latestInjuryClass(studentId),
  ]);
  const who = callee(t, student?.contact ?? null);

  return (
    <section className="grid gap-1 rounded-xl border bg-card p-6" aria-labelledby="injury-title">
      <div className="mb-2 flex items-center gap-2">
        <h2 id="injury-title" className="min-w-0 flex-1 text-card-title font-semibold">
          {t("card.title")}
        </h2>
        {addClass ? (
          <Button asChild variant="outline" className="min-h-11 sm:min-h-10">
            <Link href={`/staff/sessions/${addClass}/injury?student=${studentId}`}>{t("card.add")}</Link>
          </Button>
        ) : null}
      </div>
      <ul>
        {records.map((r) => {
          const when = occurredText(t, r.occurred_at);
          const head =
            r.class_starts_at && r.class_ends_at
              ? t("card.whenInClass", { when, time: timeRange(tc, r.class_starts_at, r.class_ends_at) })
              : when;
          const meta = [
            r.helpers ? t("card.helpers", { names: r.helpers }) : null,
            r.parent_informed_at ? t("card.informed", { who, time: clockText(t, r.parent_informed_at, r.occurred_at) }) : null,
            r.created_by_name ? t("card.by", { name: r.created_by_name }) : null,
          ].filter(Boolean);
          const occurred = bkkParts(r.occurred_at);
          const informed = r.parent_informed_at ? bkkParts(r.parent_informed_at) : { date: occurred.date, time: "" };
          return (
            <li key={r.id} className="flex items-start gap-3 border-t py-3 first:border-t-0 first:pt-1 last:pb-0">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-warning text-warning-foreground" aria-hidden>
                <Bandage className="size-5" />
              </span>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="text-label font-semibold">{head}</p>
                <p className="text-label break-words">{t("card.body", { what: r.what_happened, care: r.care_given })}</p>
                {meta.length > 0 ? <p className="text-meta text-muted-foreground">{meta.join(" · ")}</p> : null}
                {r.edit_count > 0 ? (
                  <p className="text-meta text-muted-foreground">
                    {t("card.edited", { count: r.edit_count, when: r.updated_at ? dayClockText(t, r.updated_at) : "" })}{" "}
                    <EditHistoryDialog steps={historySteps(t, r)} />
                  </p>
                ) : null}
              </div>
              {r.can_edit ? (
                <EditInjuryDialog
                  reportId={r.id}
                  studentId={studentId}
                  initial={{
                    occurredDate: occurred.date,
                    occurredTime: occurred.time,
                    whatHappened: r.what_happened,
                    careGiven: r.care_given,
                    helpers: r.helpers ?? "",
                    informedDate: informed.date,
                    informedTime: informed.time,
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
