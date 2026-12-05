import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { listUpcomingTrials } from "@/features/trial/queries";
import { sessionDate, sessionTime } from "@/features/trial/shared";
import { requireRole } from "@/lib/auth";
import { sessionKind } from "@/lib/class-label";
import { cn, todayInBangkok } from "@/lib/utils";

/** ทดลองเรียน: trial students from today on, grouped by class; tap one to assess (T2). */
export default async function TrialsPage() {
  await requireRole("admin", "branch_manager", "teacher");
  const [t, tc, groups] = await Promise.all([getTranslations("trial"), getTranslations(), listUpcomingTrials()]);
  const today = todayInBangkok();

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      {groups.length === 0 ? (
        <EmptyState
          title={t("empty")}
          description={t("emptyHint")}
          action={
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/staff/registrations">{t("openRegistrations")}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6">
          {groups.map((g) => {
            const isToday = g.session.class_date === today;
            return (
              <section key={g.session.id} className="grid gap-2.5" aria-labelledby={`trial-${g.session.id}`}>
                <h2 id={`trial-${g.session.id}`} className="flex flex-wrap items-center gap-2 text-label font-semibold">
                  {isToday ? <StatusPill tone="warn">{t("today")}</StatusPill> : null}
                  {t("classAt", { date: sessionDate(g.session.class_date), time: sessionTime(g.session) })} · {sessionKind(tc, g.session)}
                  <span className="font-normal text-muted-foreground">
                    {g.branchName} · {t("count", { count: g.rows.length })}
                  </span>
                </h2>
                <ul className={cn("divide-y rounded-2xl border bg-card", isToday && "border-foreground")}>
                  {g.rows.map((r) => (
                    <li key={r.id}>
                      <Link
                        href={`/staff/trials/${r.id}`}
                        className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted focus-visible:bg-muted"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-body font-semibold">
                            {r.nickname ?? (r.studentName || "–")}
                            {r.nickname ? <span className="font-normal text-muted-foreground"> {r.studentName}</span> : null}
                          </p>
                          {r.parentName ? <p className="truncate text-meta text-muted-foreground">{t("parent", { name: r.parentName })}</p> : null}
                        </div>
                        {r.assessed ? (
                          <StatusPill tone={r.attendedAt ? "ok" : "warn"}>{r.attendedAt ? t("assessed") : t("absentBadge")}</StatusPill>
                        ) : (
                          <StatusPill tone="gold">{t("notAssessed")}</StatusPill>
                        )}
                        <ChevronRight className="size-[18px] shrink-0 text-muted-foreground" aria-label={t("assess")} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
