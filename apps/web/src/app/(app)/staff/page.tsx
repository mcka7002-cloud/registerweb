import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ClipboardList, ScanLine, Search } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { listTodaySessions } from "@/features/booking/queries";
import { countOpenRegistrations } from "@/features/students/queries";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { sessionKind } from "@/lib/class-label";
import { formatThaiDate, todayInBangkok } from "@/lib/utils";

/**
 * Staff landing page. Teachers go straight to "คลาสวันนี้" (T1, their first tab). Managers and admins see today's
 * classes of their branches and the applications waiting.
 */
export default async function StaffHomePage() {
  const me = await requireRole(...STAFF_ROLES);
  if (me.role === "teacher") redirect("/staff/sessions");
  const today = todayInBangkok();
  const [t, tc, sessions, pending] = await Promise.all([
    getTranslations("students.staffHome"),
    getTranslations(),
    listTodaySessions(me.role === "admin" ? "all" : me.branchIds, today),
    countOpenRegistrations(),
  ]);

  return (
    <>
      <PageHeader
        title={t("title")}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/staff/students">
                <Search /> {t("students")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/kiosk">
                <ScanLine /> {t("kiosk")}
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="grid content-start gap-3" aria-labelledby="today-title">
          <h2 id="today-title" className="text-card-title font-semibold">
            {t("today", { date: formatThaiDate(today, { weekday: "long", day: "numeric", month: "long" }) })}
          </h2>
          {sessions.length === 0 ? (
            <EmptyState title={t("noSessions")} />
          ) : (
            <ul className="overflow-hidden rounded-2xl border bg-card">
              <li className="grid grid-cols-[1fr_1fr_auto_auto] gap-4 bg-muted px-5 py-2.5 text-meta font-semibold text-muted-foreground">
                <span>{t("time")}</span>
                <span>{t("branch")}</span>
                <span className="w-16 text-right">{t("booked")}</span>
                <span className="w-16 text-right">{t("attended")}</span>
              </li>
              {sessions.map((s) => (
                <li key={s.id} className="border-t">
                  <Link
                    href={`/staff/sessions/${s.id}`}
                    className="grid grid-cols-[1fr_1fr_auto_auto] items-center gap-4 px-5 py-3.5 text-label transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                  >
                    <span className="font-medium tabular-nums">
                      {s.starts_at.slice(0, 5)}–{s.ends_at.slice(0, 5)}
                      <span className="block text-meta font-normal text-muted-foreground">{sessionKind(tc, s)}</span>
                    </span>
                    <span className="text-muted-foreground">{s.branch}</span>
                    <span className="w-16 text-right tabular-nums">
                      {s.booked}
                      {s.capacity ? <span className="text-muted-foreground">/{s.capacity}</span> : null}
                    </span>
                    <span className="w-16 text-right font-semibold text-success-foreground tabular-nums">{s.attended}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="grid content-start gap-3 rounded-xl border bg-card p-5" aria-labelledby="pending-title">
          <h2 id="pending-title" className="flex items-center gap-2 text-card-title font-semibold">
            <ClipboardList className="size-5 text-muted-foreground" aria-hidden />
            {t("pending")}
          </h2>
          <p className="font-heading text-display">{t("pendingCount", { count: pending })}</p>
          <Button asChild className="w-fit">
            <Link href="/staff/registrations">{t("openRegistrations")}</Link>
          </Button>
        </section>
      </div>
    </>
  );
}
