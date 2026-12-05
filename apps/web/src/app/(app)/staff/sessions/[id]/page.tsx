import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Bandage, ChevronLeft } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { FocusHeader } from "@/components/focus-header";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { RosterList } from "@/features/attendance/components/roster-list";
import { SessionTeachersDialog } from "@/features/attendance/components/session-teachers-dialog";
import { getRoster, listBranchStaff } from "@/features/attendance/queries";
import { hhmm, showStaffCheckin } from "@/features/attendance/shared";
import { thaiWeekdayDate } from "@/features/students/format";
import { listSessionTrials } from "@/features/trial/queries";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { OverCapacity } from "@/features/attendance/components/over-capacity";
import { sessionKind } from "@/lib/class-label";
import { todayInBangkok } from "@/lib/utils";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One class: roster with every check-in (method, reason, who), "เช็คชื่อแทน", class teachers and the admin's void. */
export default async function RosterPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireRole(...STAFF_ROLES);
  const { id } = await params;
  const [t, tt, tc] = await Promise.all([getTranslations("attendance.roster"), getTranslations("attendance.today"), getTranslations()]);
  const roster = UUID.test(id) ? await getRoster(id) : null;
  // Class times are readable by everyone who is signed in, the children are not: without this, a class of another branch
  // opens as an empty list.
  const inBranch = roster != null && (me.role === "admin" || me.branchIds.includes(roster.session.branch_id));

  if (!roster || !inBranch) {
    return (
      <>
        <PageHeader title={t("title")} />
        <EmptyState
          title={t("notFound")}
          action={
            <Button asChild variant="outline" size="lg">
              <Link href="/staff/sessions">{t("back")}</Link>
            </Button>
          }
        />
      </>
    );
  }

  const { session, rows } = roster;
  const isManager = me.role === "admin" || (me.role === "branch_manager" && me.branchIds.includes(session.branch_id));
  const canCheckin = !session.cancelled && showStaffCheckin(me, session);
  const [staff, trials] = await Promise.all([isManager ? listBranchStaff(session.branch_id) : Promise.resolve([]), listSessionTrials(session.id)]);
  const dateText = thaiWeekdayDate(session.class_date);
  const time = `${hhmm(session.starts_at)}–${hhmm(session.ends_at)}`;

  return (
    <>
      <FocusHeader title={`${dateText} · ${time}`} backHref="/staff/sessions" desktopHidden />
      <Link
        href="/staff/sessions"
        className="mb-4 hidden w-fit items-center gap-1 rounded-sm text-meta text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none lg:flex"
      >
        <ChevronLeft className="size-[18px]" aria-hidden /> {t("back")}
      </Link>
      <PageHeader
        desktopTitleOnly
        title={
          <>
            {dateText} <span className="tabular-nums">{time}</span>
          </>
        }
        description={
          <>
            {sessionKind(tc, session)} · {session.branch} ·{" "}
            {session.teachers.length > 0 ? t("teachers", { names: session.teachers.map((x) => x.name).join(", ") }) : t("noTeachers")}
          </>
        }
        actions={
          isManager && !session.cancelled ? (
            <SessionTeachersDialog sessionId={session.id} staff={staff} current={session.teachers.map((x) => x.id)} />
          ) : null
        }
      />

      {session.cancelled ? (
        <p className="mb-4 rounded-md bg-warning px-4 py-3 text-label font-medium text-warning-foreground">{t("cancelled")}</p>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-card-title font-semibold">{t("title")}</h2>
        <StatusPill tone="neutral">{t("summary", { booked: roster.booked, checkedIn: roster.checkedIn })}</StatusPill>
        {session.capacity ? <StatusPill tone="neutral">{t("capacity", { booked: roster.booked, capacity: session.capacity })}</StatusPill> : null}
        <OverCapacity booked={roster.booked} capacity={session.capacity} />
        {trials.length > 0 ? <StatusPill tone="gold">{tt("summaryTrials", { count: trials.length })}</StatusPill> : null}
      </div>

      {!canCheckin && !session.cancelled && me.role === "teacher" ? (
        <p className="mb-3 rounded-md bg-muted px-4 py-3 text-meta text-muted-foreground">{t("noCheckinRight")}</p>
      ) : null}

      <RosterList
        rows={rows}
        trials={trials}
        sessionId={session.id}
        classTime={tt("classTime", { time })}
        canCheckin={canCheckin}
        isAdmin={me.role === "admin"}
        detailed
        today={todayInBangkok()}
      />
      {canCheckin ? <p className="mt-3 text-meta text-muted-foreground">{tt("note")}</p> : null}
      {!session.cancelled && rows.length > 0 ? (
        <Button asChild variant="outline" size="lg" className="mt-4 w-full lg:w-fit">
          <Link href={`/staff/sessions/${session.id}/injury`}>
            <Bandage aria-hidden /> {t("injury")}
          </Link>
        </Button>
      ) : null}
    </>
  );
}
