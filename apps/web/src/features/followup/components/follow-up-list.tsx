import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { StatusPill } from "@/components/ui/status-pill";
import { cn, formatThaiDate } from "@/lib/utils";
import { phoneText, type FollowUpRow } from "../shared";
import { CallDialog } from "./call-dialog";

/** Desktop columns of D11; below xl each row stacks into a card with inline labels. */
const COLS =
  "xl:grid xl:grid-cols-[minmax(0,1.4fr)_minmax(150px,0.7fr)_120px_minmax(0,0.8fr)_minmax(0,1.3fr)_136px] xl:items-center xl:gap-4";

const callDate = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

const head = "text-meta font-semibold text-muted-foreground";
const telLink =
  "-my-2.5 inline-flex min-h-11 w-fit items-center rounded-sm text-meta text-muted-foreground tabular-nums underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none";

/** D11 table: นักเรียน, เหตุผล, มาเรียนล่าสุด, ผู้ปกครอง (with a tel: link), โทรล่าสุด and "บันทึกการโทร". */
export async function FollowUpList({ rows }: { rows: FollowUpRow[] }) {
  const t = await getTranslations("followup");

  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div aria-hidden className={cn("hidden bg-muted px-5 py-2.5", COLS)}>
        <span className={head}>{t("columns.student")}</span>
        <span className={head}>{t("columns.reason")}</span>
        <span className={head}>{t("columns.lastAttended")}</span>
        <span className={head}>{t("columns.contact")}</span>
        <span className={head}>{t("columns.lastCall")}</span>
        <span />
      </div>
      <ul>
        {rows.map((r) => {
          const shown = r.nickname ?? r.name;
          const who = r.contactRelation ?? t("self");
          const lastAttended = r.lastAttended ? formatThaiDate(r.lastAttended) : null;
          const call = r.lastCall;
          const callMeta = call
            ? [callDate.format(new Date(call.at)), call.byName, call.count > 1 ? t("lastCall.count", { count: call.count }) : null]
                .filter(Boolean)
                .join(" · ")
            : null;

          return (
            <li key={r.studentId} className={cn("grid gap-2.5 border-t px-5 py-4 first:border-t-0 xl:first:border-t", COLS)}>
              <div className="grid min-w-0 gap-0.5">
                <Link
                  href={`/staff/students/${r.studentId}`}
                  aria-label={t("openStudent", { name: r.name })}
                  className="-my-2.5 inline-flex min-h-11 w-fit items-center rounded-sm text-label font-semibold underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
                >
                  {shown}
                </Link>
                <span className="text-meta text-muted-foreground">{[r.nickname ? r.name : null, r.branchName].filter(Boolean).join(" · ")}</span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <StatusPill tone={r.reason === "absent" ? "warn" : "danger"}>{t(`reason.${r.reason}`, { days: r.days })}</StatusPill>
                <span className="text-meta text-muted-foreground xl:hidden">
                  {lastAttended ? t("lastAttendedLine", { date: lastAttended }) : t("neverAttended")}
                </span>
              </div>

              <span className={cn("hidden text-label xl:block", lastAttended ? "font-medium" : "text-muted-foreground")}>
                {lastAttended ?? t("neverAttended")}
              </span>

              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 xl:grid xl:gap-0.5">
                <span className="text-label font-medium">{who}</span>
                {r.phone ? (
                  <a href={`tel:${r.phone}`} className={telLink} aria-label={t("callTo", { who, phone: phoneText(r.phone) })}>
                    {phoneText(r.phone)}
                  </a>
                ) : (
                  <span className="text-meta text-muted-foreground">{t("noPhone")}</span>
                )}
              </div>

              <div className="grid min-w-0 gap-0.5">
                {call ? (
                  <>
                    <span className="text-help text-muted-foreground xl:hidden">{t("lastCall.label")}</span>
                    <span className="text-label font-medium break-words">
                      {call.note ? t("lastCall.withNote", { result: t(`results.${call.result}`), note: call.note }) : t(`results.${call.result}`)}
                    </span>
                    <span className="text-meta text-muted-foreground">{callMeta}</span>
                  </>
                ) : (
                  <>
                    <span className="text-meta text-muted-foreground xl:hidden">{t("lastCall.none")}</span>
                    <span className="hidden text-label text-muted-foreground xl:block">
                      <span aria-hidden>—</span>
                      <span className="sr-only">{t("lastCall.none")}</span>
                    </span>
                  </>
                )}
              </div>

              <div className="pt-1 xl:flex xl:justify-end xl:pt-0">
                <CallDialog
                  studentId={r.studentId}
                  name={shown}
                  reason={r.reason}
                  days={r.days}
                  lastAttended={lastAttended}
                  who={who}
                  phone={r.phone}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
