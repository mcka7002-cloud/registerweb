import { CalendarDays } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import type { MyRegistration } from "@/features/register/queries";
import { formatThaiDate, formatThaiDateTimeText } from "@/lib/utils";
import { hhmm } from "../format";

/** Applications still waiting for a teacher (pending or trial booked), under the student cards on the home page. */
export async function WaitingCard({ items }: { items: MyRegistration[] }) {
  const [t, tr] = await Promise.all([getTranslations("portal.waiting"), getTranslations("register")]);
  return (
    <Card className="gap-2 p-5">
      <h2 className="font-sans text-[1.0625rem] font-semibold">{t("title")}</h2>
      <ul className="flex flex-col">
        {items.map((r) => (
          <li key={r.id} className="grid gap-2 border-b py-3 last:border-b-0">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 text-label font-semibold">{r.studentName || "—"}</span>
              <StatusPill tone={r.status === "trial_booked" ? "gold" : "warn"}>
                {r.status === "trial_booked" ? t("trialBooked") : t("pending")}
              </StatusPill>
            </div>
            <p className="text-meta text-muted-foreground">
              {[r.branchName, t("submitted", { date: formatThaiDateTimeText(r.createdAt) })].filter(Boolean).join(" · ")}
            </p>
            {r.trial ? (
              <p className="flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-meta">
                <CalendarDays className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span>
                  {tr("mine.trial", {
                    date: formatThaiDate(r.trial.classDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
                    time: `${hhmm(r.trial.startsAt)}–${hhmm(r.trial.endsAt)}`,
                  })}
                </span>
              </p>
            ) : r.status === "pending" ? (
              <p className="text-meta text-muted-foreground">{tr("fields.trialNote")}</p>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="text-meta text-muted-foreground">{t("hint")}</p>
    </Card>
  );
}
