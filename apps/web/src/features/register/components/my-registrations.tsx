import { getTranslations } from "next-intl/server";
import { CalendarDays } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusPill, type StatusTone } from "@/components/ui/status-pill";
import { hhmm } from "@/features/portal/format";
import { formatThaiDate, formatThaiDateTimeText } from "@/lib/utils";
import type { MyRegistration, RegistrationStatus } from "../queries";

const TONE: Record<RegistrationStatus, StatusTone> = {
  pending: "warn",
  trial_booked: "gold",
  approved: "ok",
  rejected: "danger",
};

/** "ใบสมัครที่ส่งแล้ว": every application from this account with its status pill (under the M6 form). */
export async function MyRegistrations({ items }: { items: MyRegistration[] }) {
  const t = await getTranslations("register");

  return (
    <Card className="gap-2 p-5">
      <h2 className="font-sans text-[1.0625rem] font-semibold">{t("mine.title")}</h2>
      <ul className="flex flex-col">
        {items.map((r) => (
          <li key={r.id} className="grid gap-1 border-b py-3 last:border-b-0">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 text-label font-semibold">{r.studentName || "—"}</span>
              <StatusPill tone={TONE[r.status]}>{t(`status.${r.status}`)}</StatusPill>
            </div>
            <p className="text-meta text-muted-foreground">
              {[r.branchName, t("mine.submittedOn", { date: formatThaiDateTimeText(r.createdAt) })].filter(Boolean).join(" · ")}
            </p>
            {r.trial ? (
              <p className="mt-1 flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-meta">
                <CalendarDays className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span>
                  {t("mine.trial", {
                    date: formatThaiDate(r.trial.classDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
                    time: `${hhmm(r.trial.startsAt)}–${hhmm(r.trial.endsAt)}`,
                  })}
                </span>
              </p>
            ) : null}
            {r.status === "rejected" && r.rejectReason ? (
              <p className="text-meta font-medium text-primary">{t("mine.rejectReason", { reason: r.rejectReason })}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
