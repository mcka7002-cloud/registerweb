import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CalendarDays } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { listSessionTrials } from "@/features/trial/queries";
import type { Me } from "@/lib/auth";
import { formatThaiDate } from "@/lib/utils";
import { getRoster, type SessionRow } from "../queries";
import { hhmm, showStaffCheckin } from "../shared";
import { RosterList } from "./roster-list";
import { SessionChips } from "./session-chips";

const nowHhmm = () =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Bangkok" }).format(new Date());

/**
 * T1 · คลาสวันนี้ (phone): today's class times as chips (a teacher sees the classes they teach when they have any),
 * the roster of the chosen class with "เช็คชื่อแทน" (T1b) and the trial students to assess.
 */
export async function TodayClasses({
  me,
  today,
  sessions,
  selectedId,
}: {
  me: Me;
  today: string;
  /** sessions from listSessions (any days); only today's are used */
  sessions: SessionRow[];
  selectedId?: string;
}) {
  const t = await getTranslations("attendance.today");
  const todays = sessions.filter((s) => s.class_date === today);
  const mine = todays.filter((s) => s.mine);
  const shown = me.role === "teacher" && mine.length > 0 ? mine : todays;
  const dateText = formatThaiDate(today, { weekday: "long", day: "numeric", month: "short", year: "numeric" });

  const otherDays = (
    <Button asChild variant="outline" className="min-h-11 w-fit">
      <Link href="/staff/sessions?view=week">
        <CalendarDays /> {t("otherDays")}
      </Link>
    </Button>
  );

  if (shown.length === 0) {
    return (
      <div className="grid gap-3.5">
        <div className="grid">
          <h1 className="text-title">{t("title")}</h1>
          <p className="text-label text-muted-foreground">{dateText}</p>
        </div>
        <EmptyState title={t("empty")} description={t("emptyHint")} action={otherDays} />
      </div>
    );
  }

  const now = nowHhmm();
  const selected =
    shown.find((s) => s.id === selectedId) ?? shown.find((s) => hhmm(s.ends_at) > now) ?? shown[shown.length - 1];
  const [roster, trials] = await Promise.all([getRoster(selected.id), listSessionTrials(selected.id)]);
  const classTime = t("classTime", { time: `${hhmm(selected.starts_at)}–${hhmm(selected.ends_at)}` });
  const canCheckin = roster ? !roster.session.cancelled && showStaffCheckin(me, roster.session) : false;
  const teachers = selected.teachers.map((x) => x.name).join(", ") || t("noTeachers");

  return (
    <div className="grid gap-3.5">
      <div className="grid">
        <h1 className="text-title">{t("title")}</h1>
        <p className="text-label text-muted-foreground">{t("subtitle", { date: dateText, branch: selected.branchName })}</p>
      </div>
      <SessionChips
        label={t("title")}
        selectedId={selected.id}
        items={shown.map((s) => ({ id: s.id, label: t("classTime", { time: `${hhmm(s.starts_at)}–${hhmm(s.ends_at)}` }) }))}
      />
      <p className="text-meta text-muted-foreground">
        {[
          t("summary", { teachers, booked: roster?.booked ?? selected.booked, checkedIn: roster?.checkedIn ?? selected.checkedIn }),
          trials.length > 0 ? t("summaryTrials", { count: trials.length }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <RosterList
        rows={roster?.rows ?? []}
        trials={trials}
        sessionId={selected.id}
        classTime={classTime}
        canCheckin={canCheckin}
        today={today}
      />
      <p className="text-meta text-muted-foreground">{t("note")}</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="secondary" className="min-h-11">
          <Link href={`/staff/sessions/${selected.id}`}>{t("openRoster")}</Link>
        </Button>
        {otherDays}
      </div>
    </div>
  );
}
