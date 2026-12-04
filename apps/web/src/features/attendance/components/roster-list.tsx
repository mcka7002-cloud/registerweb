import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Hand, ScanLine, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { BeltIcon } from "@/features/belts/belt";
import { ageInYears } from "@/features/students/format";
import type { SessionTrialRow } from "@/features/trial/queries";
import { cn } from "@/lib/utils";
import type { RosterRow } from "../roster";
import { CareSheet } from "./care-sheet";
import { CheckinSheet } from "./checkin-sheet";
import { VoidAttendanceDialog } from "./void-attendance-dialog";

const timeBkk = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Bangkok" }).format(new Date(iso));

/**
 * Class roster (Figma T1 "Roster"): white card, one row per student — belt, nickname (with the "ข้อควรระวัง" mark, T1c)
 * over full name, and on the right "มาแล้ว HH:MM" or the "เช็คชื่อแทน" sheet. Trial students (not students yet) follow
 * with a gold pill and "ประเมิน". A student who moved to another branch keeps a row without name, belt or actions.
 * `detailed` (the class page) adds each check-in's method, reason, who recorded it, and the admin's void button.
 */
export async function RosterList({
  rows,
  trials = [],
  sessionId,
  classTime,
  canCheckin,
  isAdmin = false,
  detailed = false,
  today,
}: {
  rows: RosterRow[];
  trials?: SessionTrialRow[];
  sessionId: string;
  classTime: string;
  canCheckin: boolean;
  isAdmin?: boolean;
  detailed?: boolean;
  today: string;
}) {
  const [t, tr, tb] = await Promise.all([
    getTranslations("attendance.today"),
    getTranslations("attendance.roster"),
    getTranslations("attendance.bookingStatus"),
  ]);

  if (rows.length === 0 && trials.length === 0) {
    return <p className="rounded-2xl border bg-card p-6 text-center text-label text-muted-foreground">{t("rosterEmpty")}</p>;
  }

  return (
    <ul className="divide-y rounded-2xl border bg-card px-4 py-1">
      {rows.map((r) => {
        const { student, bookingStatus, attendances } = r;
        const active = attendances.filter((a) => !a.voided_at);
        const arrived = active[0];
        const showCheckin = student !== null && canCheckin && !arrived && bookingStatus === "booked";
        return (
          <li key={r.key} className="grid grid-cols-[minmax(0,1fr)] gap-2 py-3">
            <div className="flex items-center gap-3">
              {student ? (
                <>
                  <BeltIcon rankId={student.beltRankId} title={student.belt ?? undefined} className="h-[17px]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="max-w-full truncate text-body font-semibold">{student.nickname ?? student.name}</p>
                      {student.care ? <CareSheet name={student.nickname ?? student.name} care={student.care} /> : null}
                    </div>
                    <p className="truncate text-meta text-muted-foreground">{student.nickname ? student.name : student.code}</p>
                  </div>
                </>
              ) : (
                <>
                  {/* as wide as the belt in the other rows */}
                  <UserRound className="h-[17px] w-[25px] shrink-0 text-subtle-foreground" aria-hidden />
                  <p className="min-w-0 flex-1 text-label text-muted-foreground">{tr("movedAway")}</p>
                </>
              )}
              {arrived ? (
                <StatusPill tone="ok">{t("arrived", { time: timeBkk(arrived.recorded_at) })}</StatusPill>
              ) : showCheckin ? (
                <CheckinSheet
                  sessionId={sessionId}
                  studentId={student.id}
                  studentLabel={student.nickname ?? student.name}
                  classTime={classTime}
                />
              ) : bookingStatus === "absent" ? (
                <StatusPill tone="warn">{tb("absent")}</StatusPill>
              ) : bookingStatus == null ? (
                <StatusPill tone="neutral">{tr("noBooking")}</StatusPill>
              ) : (
                <StatusPill tone="neutral">{t("notArrived")}</StatusPill>
              )}
            </div>

            {detailed && attendances.length > 0 ? (
              <ul className="grid gap-2 pl-[39px]">
                {attendances.map((a) => {
                  const voided = a.voided_at != null;
                  return (
                    <li
                      key={a.id}
                      className={cn(
                        "flex flex-col gap-2 rounded-md px-3.5 py-2.5 text-meta sm:flex-row sm:items-center",
                        voided ? "bg-muted text-muted-foreground" : "bg-success/60",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className={cn("flex flex-wrap items-center gap-2 font-medium", voided && "line-through")}>
                          {a.method === "manual" ? <Hand className="size-4" aria-hidden /> : <ScanLine className="size-4" aria-hidden />}
                          {a.method === "manual" ? tr("manual") : tr("scan")}
                          {a.is_trial ? <StatusPill tone="gold">{tr("trial")}</StatusPill> : null}
                          {a.reason ? <span className="font-normal">· {tr("reason", { reason: a.reason })}</span> : null}
                        </p>
                        <p className={cn("text-help text-muted-foreground", voided && "line-through")}>
                          {tr("recordedBy", { name: a.recordedBy ?? tr("unknownPerson"), time: timeBkk(a.recorded_at) })}
                        </p>
                        {voided ? (
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-help">
                            <StatusPill tone="danger">{tr("voided")}</StatusPill>
                            <span className="text-primary-press">
                              {tr("voidReason", { name: a.voidedBy ?? tr("unknownPerson"), reason: a.void_reason ?? "" })}
                            </span>
                          </p>
                        ) : null}
                      </div>
                      {isAdmin && !voided ? (
                        <div className="sm:shrink-0">
                          <VoidAttendanceDialog sessionId={sessionId} attendanceId={a.id} />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </li>
        );
      })}

      {trials.map((r) => (
        <li key={r.id} className="flex items-center gap-3 py-3">
          <BeltIcon rankId={0} className="h-[17px]" />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-1.5">
              <span className="text-body font-semibold">{r.nickname ?? (r.studentName || "–")}</span>
              <StatusPill tone="gold">{t("trial")}</StatusPill>
            </p>
            <p className="truncate text-meta text-muted-foreground">
              {[r.nickname ? r.studentName : null, r.birthDate ? t("age", { years: ageInYears(r.birthDate, today) }) : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <Button asChild variant="secondary" className="min-h-11 sm:min-h-10">
            <Link href={`/staff/trials/${r.id}`}>{r.assessed ? t("assessed") : t("assess")}</Link>
          </Button>
        </li>
      ))}
    </ul>
  );
}
