import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea, QueryLink } from "@/components/pending-nav";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { TodayClasses } from "@/features/attendance/components/today-classes";
import { listSessions, type SessionRow } from "@/features/attendance/queries";
import { hhmm } from "@/features/attendance/shared";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { OverCapacity } from "@/features/attendance/components/over-capacity";
import { sessionKind } from "@/lib/class-label";
import { cn, formatThaiDate, todayInBangkok } from "@/lib/utils";

/**
 * คลาสและเช็คชื่อ. Phone: T1 "คลาสวันนี้" (today's classes and roster). Desktop, or `?view=week` on a phone: every
 * class from today to 7 days ahead, the teacher's own first.
 */
export default async function SessionsPage({ searchParams }: { searchParams: Promise<{ view?: string; session?: string }> }) {
  const me = await requireRole(...STAFF_ROLES);
  const { view, session } = await searchParams;
  const week = view === "week";
  const today = todayInBangkok();
  const [t, tc, sessions] = await Promise.all([getTranslations("attendance.list"), getTranslations(), listSessions(me, today)]);
  const isTeacher = me.role === "teacher";
  const mine = sessions.filter((s) => s.mine);
  const groups: { title: string | null; rows: SessionRow[] }[] =
    isTeacher && mine.length > 0
      ? [
          { title: t("mine"), rows: mine },
          { title: t("others"), rows: sessions.filter((s) => !s.mine) },
        ]
      : [{ title: null, rows: sessions }];

  return (
    <>
      <PendingArea fallback={<PageSkeleton kind="table" />}>
        {week ? null : (
          <div className="lg:hidden">
            <TodayClasses me={me} today={today} sessions={sessions} selectedId={session} />
          </div>
        )}

        <div className={cn(!week && "hidden lg:block")}>
          <PageHeader
            title={t("title")}
            description={t("description")}
            actions={
              week ? (
                <Button asChild variant="outline" className="min-h-11 lg:hidden">
                  <QueryLink href="/staff/sessions">{t("todayView")}</QueryLink>
                </Button>
              ) : null
            }
          />
          {sessions.length === 0 ? (
            <EmptyState title={t("empty")} description={t("emptyHint")} />
          ) : (
            <div className="grid gap-8">
              {groups
                .filter((g) => g.rows.length > 0)
                .map((g) => (
                  <section key={g.title ?? "all"} className="grid gap-3">
                    {g.title ? <h2 className="text-card-title font-semibold">{g.title}</h2> : null}
                    <ul className="overflow-hidden rounded-2xl border bg-card">
                      {g.rows.map((s) => {
                        const dateText = formatThaiDate(s.class_date, { weekday: "long", day: "numeric", month: "short" });
                        return (
                          <li key={s.id} className="border-b last:border-b-0">
                            <Link
                              href={`/staff/sessions/${s.id}`}
                              aria-label={`${t("openRoster")} ${dateText} ${hhmm(s.starts_at)}`}
                              className="flex flex-col gap-3 px-5 py-3.5 transition-colors outline-none hover:bg-muted focus-visible:bg-muted sm:flex-row sm:items-center"
                            >
                              <div className="grid min-w-0 flex-1 gap-0.5">
                                <p className="flex flex-wrap items-center gap-2 text-label font-semibold">
                                  {dateText}
                                  <span className="tabular-nums">
                                    {hhmm(s.starts_at)}–{hhmm(s.ends_at)}
                                  </span>
                                  {s.class_date === today ? <StatusPill tone="warn">{t("today")}</StatusPill> : null}
                                  <OverCapacity booked={s.booked} capacity={s.capacity} />
                                </p>
                                <p className="text-meta text-muted-foreground">
                                  {sessionKind(tc, s)} · {s.branch} · {t("teachers")}: {s.teachers.length > 0 ? s.teachers.map((x) => x.name).join(", ") : t("noTeachers")}
                                </p>
                              </div>
                              <div className="flex items-center gap-6 text-meta">
                                <span className="grid text-right">
                                  <span className="text-muted-foreground">{t("booked")}</span>
                                  <span className="text-label font-semibold tabular-nums">
                                    {s.booked}
                                    {s.capacity ? <span className="font-normal text-muted-foreground">/{s.capacity}</span> : null}
                                  </span>
                                </span>
                                <span className="grid text-right">
                                  <span className="text-muted-foreground">{t("checkedIn")}</span>
                                  <span className="text-label font-semibold text-success-foreground tabular-nums">{s.checkedIn}</span>
                                </span>
                                <ChevronRight className="ml-auto size-[18px] text-muted-foreground sm:ml-0" aria-hidden />
                              </div>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
            </div>
          )}
        </div>
      </PendingArea>
    </>
  );
}
