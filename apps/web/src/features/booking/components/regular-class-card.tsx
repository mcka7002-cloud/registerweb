import { Repeat } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { formatClassDay } from "@/features/portal/format";
import { classTypesText, packageLabel } from "@/lib/class-label";
import { formatThaiDate, todayInBangkok } from "@/lib/utils";
import { getRegularCard } from "../queries";
import { regularLine } from "../regular";
import { ChangeRegularDialog } from "./change-regular-dialog";

/**
 * D3e "คาบประจำ" on the staff student page (Figma 344:2699): the weekly classes and time, the package, the last class
 * still booked and who chose or changed them and when, with "เปลี่ยนคาบประจำ" (D3f) for every staff role of the branch
 * (answer 129; `change_regular_classes` checks it). Not shown when the student has no weekly package in use.
 */
export async function RegularClassCard({ studentId }: { studentId: string }) {
  const today = todayInBangkok();
  const data = await getRegularCard(studentId, today);
  if (!data) return null;
  const [t, tc] = await Promise.all([getTranslations("booking.regular"), getTranslations()]);
  const [p] = data.packages;
  const label = (x: (typeof data.packages)[number]) =>
    packageLabel(tc, { class_types: x.class_types, sessions: x.sessions_total, days: x.duration_days });
  const setOn = p.regular_set_at ? formatThaiDate(todayInBangkok(new Date(p.regular_set_at))) : null;
  const setBy =
    !p.set_by || !setOn
      ? null
      : p.set_by.kind === "parent"
        ? t("setByParent", { date: setOn })
        : p.set_by.kind === "staff"
          ? t("setByStaff", { name: p.set_by.name, date: setOn })
          : t("setByUnknown", { date: setOn });
  const isSet = p.regular_schedules !== null;

  return (
    <section className="grid gap-3 rounded-xl border bg-card p-6" aria-labelledby="regular-title">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="regular-title" className="min-w-0 flex-1 text-card-title font-semibold">
          {t("title")}
        </h2>
        <ChangeRegularDialog
          studentId={studentId}
          studentName={data.studentName}
          today={today}
          isSet={isSet}
          bookedMost={data.bookedMost}
          packages={data.packages.map((x) => ({
            id: x.id,
            label: t("packageOption", { label: label(x), count: x.remaining }),
            types: classTypesText(tc, x.class_types),
            current: x.regular_schedules ?? [],
            from: x.next_booked ?? today,
            lastDay: x.expires_on,
            options: x.options,
          }))}
        />
      </div>
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-muted">
          <Repeat className="size-5" aria-hidden />
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className="text-label font-semibold">{isSet && data.slots.length > 0 ? regularLine(tc, data.slots, " · ") : t("notSet")}</p>
          <p className="text-meta text-muted-foreground">
            {[label(p), p.booked_until ? t("bookedUntil", { date: formatClassDay(p.booked_until) }) : null, setBy].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
    </section>
  );
}
