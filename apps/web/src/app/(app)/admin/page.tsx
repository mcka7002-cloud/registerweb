import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { salesTotals } from "@/features/accounting/csv";
import { formatThaiMonth } from "@/features/accounting/month";
import { listSales } from "@/features/accounting/queries";
import { openRegistrations } from "@/features/admin/home";
import { listSessions } from "@/features/attendance/queries";
import { CallDialog } from "@/features/followup/components/call-dialog";
import { listFollowUp } from "@/features/followup/queries";
import { phoneText } from "@/features/followup/shared";
import { listReviewQueue } from "@/features/payments/review-queries";
import { formatThaiDateTime } from "@/features/students/format";
import { listRegistrationsForReview } from "@/features/students/queries";
import { requireRole } from "@/lib/auth";
import { sessionKind, timeRange } from "@/lib/class-label";
import { cn, formatBaht, formatThaiDate, todayInBangkok } from "@/lib/utils";

/** Rows shown per list; the heading still counts everything. */
const LIMIT = 5;

const SETTINGS = [
  { href: "/admin/branches", key: "branches" },
  { href: "/admin/schedule", key: "schedule" },
  { href: "/admin/packages", key: "packages" },
  { href: "/admin/users", key: "users" },
] as const;

const receivedDate = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

const FOCUS = "focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none";

function Panel({
  title,
  href,
  linkText,
  className,
  children,
}: {
  title: string;
  href?: string;
  linkText?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("overflow-hidden rounded-2xl border bg-card", className)}>
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        {href ? (
          <Link
            href={href}
            aria-label={`${linkText} · ${title}`}
            className={cn("-my-2.5 inline-flex min-h-11 items-center rounded-sm text-meta font-semibold text-primary underline-offset-4 hover:underline", FOCUS)}
          >
            {linkText}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Row({ title, sub, meta, action }: { title: string; sub: string; meta: string; action: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 border-t px-4 py-2.5 first:border-t-0 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(128px,auto)]">
      <div className="min-w-0">
        <p className="font-semibold break-words">{title}</p>
        <p className="text-meta text-muted-foreground break-words">{sub}</p>
      </div>
      <p className="col-start-1 text-meta text-muted-foreground lg:col-start-2 lg:row-start-1">{meta}</p>
      <div className="col-start-2 row-span-2 row-start-1 grid lg:col-start-3 lg:row-span-1">{action}</div>
    </li>
  );
}

function Empty({ children }: { children: string }) {
  return <p className="px-4 py-5 text-label text-muted-foreground">{children}</p>;
}

/** หน้าเจ้าของ: what waits for the owner today, today's classes, this month's sales and the settings pages. */
export default async function AdminHomePage() {
  const me = await requireRole("admin");
  const today = todayInBangkok();
  const month = today.slice(0, 7);
  const [t, tc, tf, tMethod, slips, allRegistrations, followUps, sessions, sales] = await Promise.all([
    getTranslations("admin.hub"),
    getTranslations(),
    getTranslations("followup"),
    getTranslations("cashier.methods"),
    listReviewQueue(),
    listRegistrationsForReview(),
    listFollowUp(null),
    listSessions(me, today, 0),
    // `false`: looking at the home page is not a read of the sales report, so no history entry.
    listSales(month, null, false).catch(() => null),
  ]);
  const registrations = openRegistrations(allRegistrations);
  const totals = sales ? salesTotals(sales) : null;

  return (
    <>
      <PageHeader
        title={t("title")}
        description={`${formatThaiDate(today, { weekday: "long", day: "numeric", month: "short", year: "numeric" })} · ${t("allBranches")}`}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-5">
        <div className="grid min-w-0 gap-4">
          <Panel title={t("slips", { count: slips.length })} href="/staff/payments" linkText={t("seeAll")}>
            {slips.length === 0 ? (
              <Empty>{t("slipsEmpty")}</Empty>
            ) : (
              <ul>
                {slips.slice(0, LIMIT).map((o) => (
                  <Row
                    key={o.id}
                    title={o.student?.name ?? o.parent ?? "—"}
                    sub={[o.student ? o.parent : null, t("sentAt", { date: formatThaiDateTime(o.created_at) })].filter(Boolean).join(" · ")}
                    meta={[t("baht", { amount: formatBaht(o.total) }), o.method ? tMethod(o.method) : null].filter(Boolean).join(" · ")}
                    action={
                      <Button asChild className="min-h-11">
                        <Link href={`/staff/payments?order=${o.id}`}>{t("checkSlip")}</Link>
                      </Button>
                    }
                  />
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={t("registrations", { count: registrations.length })} href="/staff/registrations" linkText={t("seeAll")}>
            {registrations.length === 0 ? (
              <Empty>{t("registrationsEmpty")}</Empty>
            ) : (
              <ul>
                {registrations.slice(0, LIMIT).map((r) => {
                  const booked = r.status === "trial_booked";
                  return (
                    <Row
                      key={r.id}
                      title={r.studentName}
                      sub={[r.parentName, r.branch].filter(Boolean).join(" · ")}
                      meta={booked ? t("trialBooked") : t("newSince", { date: receivedDate.format(new Date(r.created_at)) })}
                      action={
                        <Button asChild variant="outline" className="min-h-11">
                          <Link href={`/staff/registrations/${r.id}${booked ? "?tab=trial" : ""}`}>{t(booked ? "openRegistration" : "bookTrial")}</Link>
                        </Button>
                      }
                    />
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title={t("followUps", { count: followUps.length })} href="/staff/follow-up" linkText={t("seeAll")}>
            {followUps.length === 0 ? (
              <Empty>{t("followUpsEmpty")}</Empty>
            ) : (
              <ul>
                {followUps.slice(0, LIMIT).map((r) => {
                  const who = r.contactRelation ?? tf("self");
                  const call = r.lastCall ? t("lastCall", { result: tf(`results.${r.lastCall.result}`) }) : tf("lastCall.none");
                  return (
                    <Row
                      key={r.studentId}
                      title={r.name}
                      sub={[who, r.phone ? phoneText(r.phone) : tf("noPhone")].join(" · ")}
                      meta={`${tf(`reason.${r.reason}`, { days: r.days })} · ${call}`}
                      action={
                        <CallDialog
                          studentId={r.studentId}
                          name={r.nickname ?? r.name}
                          reason={r.reason}
                          days={r.days}
                          lastAttended={r.lastAttended ? formatThaiDate(r.lastAttended) : null}
                          who={who}
                          phone={r.phone}
                        />
                      }
                    />
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>

        {/* On a phone the side panels join the one column, today's classes first. */}
        <div className="min-w-0 max-lg:contents lg:grid lg:gap-4">
          <Panel title={t("classes")} href="/staff/sessions" linkText={t("otherDays")} className="max-lg:order-first">
            {sessions.length === 0 ? (
              <Empty>{t("classesEmpty")}</Empty>
            ) : (
              <ul>
                {sessions.map((s) => (
                  <li key={s.id} className="border-t first:border-t-0">
                    <Link href={`/staff/sessions/${s.id}`} className={cn("flex min-h-11 items-center gap-3 px-4 py-3 hover:bg-muted", FOCUS)}>
                      <span className="grid min-w-0 flex-1">
                        <span className="font-heading text-xl font-medium tabular-nums">{timeRange(tc, s.starts_at, s.ends_at)}</span>
                        <span className="text-meta text-muted-foreground">
                          {[sessionKind(tc, s), s.branchName, s.teachers.map((x) => x.name).join(", ")].filter(Boolean).join(" · ")}
                        </span>
                        <span className="text-meta text-muted-foreground">
                          {s.capacity === null
                            ? t("bookedOpen", { booked: s.booked, checkedIn: s.checkedIn })
                            : t("booked", { booked: s.booked, capacity: s.capacity, checkedIn: s.checkedIn })}
                        </span>
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-subtle-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={t("sales", { month: formatThaiMonth(month) })} href="/admin/sales" linkText={t("report")}>
            {totals ? (
              <div className="px-4 py-3">
                <p className="font-heading text-2xl font-medium tabular-nums">{t("baht", { amount: formatBaht(totals.total) })}</p>
                <p className="text-meta text-muted-foreground">{t("receipts", { count: totals.count, cancelled: totals.cancelled })}</p>
              </div>
            ) : (
              <Empty>{t("salesFailed")}</Empty>
            )}
          </Panel>

          <Panel title={t("settings")}>
            <ul>
              {SETTINGS.map(({ href, key }) => (
                <li key={href} className="border-t first:border-t-0">
                  <Link href={href} className={cn("flex min-h-12 items-center justify-between gap-3 px-4 font-medium hover:bg-muted", FOCUS)}>
                    {t(key)}
                    <ChevronRight className="size-5 shrink-0 text-subtle-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
