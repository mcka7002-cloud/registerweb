import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays } from "@registerweb/domain";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea, QueryLink } from "@/components/pending-nav";
import { Button } from "@/components/ui/button";
import { BranchPicker } from "@/features/admin/components/branch-picker";
import { AddScheduleDialog, ToggleScheduleButton } from "@/features/admin/components/schedule-controls";
import { WeekCalendar } from "@/features/admin/components/week-calendar";
import { listBranchOptions, listHolidays, listSchedules, listWeekSessions } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth";
import { ageGroupText } from "@/lib/class-label";
import { formatThaiDate, todayInBangkok } from "@/lib/utils";

const MONTHS_AHEAD = 3;

const mondayOf = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

/** ตารางเรียน: the classes of one week per branch; weekly classes are added here and closed or reopened. */
export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ branch?: string; week?: string }> }) {
  await requireRole("admin");
  const [t, tc] = await Promise.all([getTranslations("admin.schedule"), getTranslations()]);
  const branches = await listBranchOptions();
  if (branches.length === 0) {
    return (
      <>
        <PageHeader title={t("title")} />
        <EmptyState title={t("noBranch")} />
      </>
    );
  }

  const { branch, week } = await searchParams;
  const branchId = branches.find((b) => b.id === branch)?.id ?? branches[0].id;
  const today = todayInBangkok();
  const now = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Bangkok" }).format(new Date());
  const current = mondayOf(today);
  // The week that holds the last day classes are generated for (`_horizon` in SQL: today + 3 months).
  const [y, m, d] = today.split("-").map(Number);
  const horizon = new Date(Date.UTC(y, m - 1 + MONTHS_AHEAD, Math.min(d, new Date(Date.UTC(y, m + MONTHS_AHEAD, 0)).getUTCDate())));
  const lastWeek = mondayOf(horizon.toISOString().slice(0, 10));
  const asked = week && /^\d{4}-\d{2}-\d{2}$/.test(week) && !Number.isNaN(Date.parse(week)) ? mondayOf(week) : current;
  const monday = asked > lastWeek ? lastWeek : asked;
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const [schedules, sessions, holidays] = await Promise.all([
    listSchedules(branchId),
    listWeekSessions(branchId, monday, dates[6]),
    listHolidays(monday, dates[6]),
  ]);
  const off = holidays.filter((h) => h.branch_id === null || h.branch_id === branchId).map((h) => h.holiday_date);
  const closed = schedules.filter((s) => !s.is_active);
  const href = (w: string) => `/admin/schedule?branch=${branchId}&week=${w}`;

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<BranchPicker branches={branches} value={branchId} label={t("branch")} />}
      />
      <PendingArea fallback={<PageSkeleton kind="panel" />}>
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="lg">
              <QueryLink href={href(addDays(monday, -7))} aria-label={t("prevWeek")}>
                <ChevronLeft aria-hidden />
              </QueryLink>
            </Button>
            <p className="order-first basis-full text-center text-label font-semibold sm:order-none sm:basis-auto sm:px-2">
              {t("weekLabel", { from: formatThaiDate(monday, { day: "numeric", month: "short" }), to: formatThaiDate(dates[6]) })}
            </p>
            {monday < lastWeek ? (
              <Button asChild variant="outline" size="lg">
                <QueryLink href={href(addDays(monday, 7))} aria-label={t("nextWeek")}>
                  <ChevronRight aria-hidden />
                </QueryLink>
              </Button>
            ) : (
              <Button variant="outline" size="lg" disabled aria-label={t("nextWeek")}>
                <ChevronRight aria-hidden />
              </Button>
            )}
            {monday !== current ? (
              <Button asChild variant="ghost" size="lg">
                <QueryLink href={href(current)}>{t("thisWeek")}</QueryLink>
              </Button>
            ) : null}
            <div className="ml-auto flex flex-wrap gap-2">
              <Button asChild variant="outline" size="lg">
                <Link href="/admin/holidays">{t("holidays")}</Link>
              </Button>
              <AddScheduleDialog branchId={branchId} />
            </div>
          </div>
          {schedules.length === 0 ? (
            <EmptyState title={t("empty")} />
          ) : (
            <WeekCalendar dates={dates} sessions={sessions} schedules={schedules} off={off} today={today} now={now} />
          )}
          {closed.length > 0 ? (
            <details className="rounded-2xl border bg-card p-4">
              <summary className="min-h-11 cursor-pointer content-center text-label font-semibold">
                {t("closedTitle", { count: closed.length })}
              </summary>
              <ul className="mt-2 grid gap-2">
                {closed.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 border-t pt-2">
                    <p className="flex-1 text-label">
                      {t(`days.${s.weekday}`)} {s.starts_at.slice(0, 5)}–{s.ends_at.slice(0, 5)} · {tc(`classType.${s.class_type}`)} ·{" "}
                      {ageGroupText(tc, s.age_min, s.age_max)}
                    </p>
                    <ToggleScheduleButton id={s.id} isActive={false} />
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      </PendingArea>
    </>
  );
}
