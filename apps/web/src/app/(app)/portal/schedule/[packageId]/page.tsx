import Link from "next/link";
import { CalendarCheck, CalendarClock, PackageX, Repeat } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { EmptyState } from "@/components/empty-state";
import { FocusHeader } from "@/components/focus-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea } from "@/components/pending-nav";
import { StickyActionBar } from "@/components/sticky-action-bar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { RegularPlan } from "@/features/booking/actions";
import { BookingCalendar, type CalendarMark } from "@/features/booking/components/booking-calendar";
import { ConfirmDaysButton } from "@/features/booking/components/confirm-days-button";
import { PickDaysForm } from "@/features/booking/components/pick-days-form";
import { BarSummary, PickStepper, WarnBox } from "@/features/booking/components/portal-parts";
import { getPackageForBooking, listHolidays, type RegularOptions } from "@/features/booking/queries";
import { bookingMode, sharedTime } from "@/features/booking/regular";
import { ChildRow } from "@/features/payments/purchase-ui";
import { ErrorBox } from "@/features/portal/components/screen-parts";
import { formatClassDay } from "@/features/portal/format";
import { packageHasBookings } from "@/features/portal/schedule-queries";
import { requireRole } from "@/lib/auth";
import { classTypesText, packageLabel, timeRange, weekdaysText } from "@/lib/class-label";
import { callRpc } from "@/lib/rpc";
import { errorKey, formatThaiDate, todayInBangkok } from "@/lib/utils";

type SearchParams = { step?: string; days?: string; first?: string };

const guid = z.guid();
const isoDate = z.iso.date();

/**
 * เลือกวันเรียนประจำ: M9 (Figma 344:2144) picks the weekly classes and the first day, M9b (344:2234, `?step=2&days=&first=`)
 * shows what `choose_regular_classes(…, false)` would book and confirms. Every rule is checked by the database; this page
 * only shows what `regular_class_options` offers and the function's answer.
 */
async function PickDaysPageContent({
  params,
  searchParams,
}: {
  params: Promise<{ packageId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireRole("customer");
  const [{ packageId }, sp, t, tc] = await Promise.all([params, searchParams, getTranslations("booking.pick"), getTranslations()]);
  const pkg = guid.safeParse(packageId).success ? await getPackageForBooking(packageId) : null;

  if (!pkg) {
    return (
      <>
        <FocusHeader title={t("title")} backHref="/portal" />
        <EmptyState icon={PackageX} title={t("notFound")} description={t("notFoundHint")} />
      </>
    );
  }

  const home = `/portal?s=${pkg.student.id}`;
  const back = (
    <Button asChild variant="outline" size="lg">
      <Link href={home}>{t("back")}</Link>
    </Button>
  );
  const childName = pkg.student.nickname || pkg.student.full_name;
  const label = packageLabel(tc, { class_types: pkg.class_types, sessions: pkg.sessions_total, days: pkg.duration_days });
  const child = <ChildRow name={pkg.student.full_name} line={t("paid", { package: label })} />;

  if (bookingMode(pkg) !== "weekly") {
    return (
      <>
        <FocusHeader title={t("title")} backHref={home} />
        <div className="flex flex-col gap-5">
          <ErrorBox title={t("failedTitle")} body={tc(errorKey("NOT_WEEKLY"))} />
          {back}
        </div>
      </>
    );
  }

  const chosen = pkg.regular_schedules !== null;
  if (chosen || (await packageHasBookings(pkg.id))) {
    return (
      <>
        <FocusHeader title={t("title")} backHref={home} />
        <EmptyState
          icon={CalendarCheck}
          title={t(chosen ? "chosenTitle" : "bookedTitle")}
          description={t(chosen ? "chosenHint" : "bookedHint")}
          action={back}
        />
      </>
    );
  }

  const opts = await callRpc<RegularOptions>("regular_class_options", { p_package: pkg.id });
  if (!opts.ok) {
    return (
      <>
        <FocusHeader title={t("title")} backHref={home} />
        <div className="flex flex-col gap-5">
          <ErrorBox title={t("failedTitle")} body={tc(errorKey(opts.code))} />
          {back}
        </div>
      </>
    );
  }
  const o = opts.data;

  const days = (sp.days ?? "").split(",").filter((d) => guid.safeParse(d).success);
  const first = sp.first && isoDate.safeParse(sp.first).success ? sp.first : null;
  let failure: string | null = null;

  if (sp.step === "2" && days.length > 0 && first) {
    const preview = await callRpc<RegularPlan>("choose_regular_classes", {
      p_package: pkg.id,
      p_schedules: days,
      p_first: first,
      p_commit: false,
    });
    if (preview.ok) {
      const plan = preview.data;
      const chosen = o.schedules.filter((s) => days.includes(s.id)).sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7));
      const times =
        sharedTime(tc, chosen) ?? chosen.map((s) => `${tc(`weekday.${s.weekday}`)} ${timeRange(tc, s.starts_at, s.ends_at)}`).join(" · ");
      const types = classTypesText(tc, [...new Set(chosen.map((s) => s.class_type))]);
      const marks: Record<string, CalendarMark[]> = {};
      for (const d of plan.dates) (marks[d.date] ??= []).push({ kind: "picked", label: d.starts_at.slice(0, 5) });
      const planHolidays = plan.dates.length
        ? await listHolidays(pkg.branch_id, plan.dates[0].date, plan.dates[plan.dates.length - 1].date)
        : [];
      const editHref = `/portal/schedule/${pkg.id}?days=${days.join(",")}&first=${first}`;
      return (
        <>
          <FocusHeader title={t("reviewTitle")} backHref={editHref} />
          <div className="flex flex-1 flex-col gap-5">
            <PickStepper step={2} />
            {child}
            <section className="grid gap-2.5" aria-labelledby="regular-title">
              <h2 id="regular-title" className="text-[1.25rem] leading-[1.35]">
                {t("regularTitle")}
              </h2>
              <div className="flex items-center gap-3.5 rounded-2xl border bg-card px-4 py-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-muted">
                  <Repeat className="size-5" aria-hidden />
                </span>
                <span className="grid min-w-0 flex-1">
                  <span className="text-body font-semibold">{weekdaysText(tc, chosen.map((s) => s.weekday))}</span>
                  <span className="text-meta text-muted-foreground">{[times, types, pkg.branch_name].filter(Boolean).join(" · ")}</span>
                </span>
              </div>
            </section>
            <section className="grid gap-2.5" aria-labelledby="dates-title">
              <h2 id="dates-title" className="text-[1.25rem] leading-[1.35]">
                {t("willBook", { count: plan.dates.length })}
              </h2>
              {plan.dates.length > 0 ? <BookingCalendar today={todayInBangkok()} marks={marks} holidays={planHolidays} /> : null}
              {plan.dates.length > 0 ? (
                <Card className="gap-0 px-5 py-1">
                  <ol>
                    {plan.dates.map((d, n) => (
                      <li key={`${d.date}-${d.schedule_id}`} className="flex items-center gap-3 border-b py-3 last:border-b-0">
                        <span className="w-5 shrink-0 text-meta text-muted-foreground tabular-nums">{n + 1}</span>
                        <span className="min-w-0 flex-1 text-label font-semibold">{formatClassDay(d.date)}</span>
                        <span className="shrink-0 text-meta text-muted-foreground tabular-nums">{timeRange(tc, d.starts_at, d.ends_at)}</span>
                      </li>
                    ))}
                  </ol>
                </Card>
              ) : null}
              {plan.last_day ? (
                <p className="text-meta text-muted-foreground">
                  {t("lastDay", { date: formatThaiDate(plan.last_day), days: pkg.duration_days })}
                </p>
              ) : null}
            </section>
            {plan.rights > 0 ? <WarnBox>{t("holidayRights", { rights: plan.rights })}</WarnBox> : null}
            {plan.short_by > plan.rights ? (
              <WarnBox>{t("shortBy", { count: plan.dates.length, short: plan.short_by - plan.rights })}</WarnBox>
            ) : null}
            <WarnBox>{t("noChange")}</WarnBox>
            <StickyActionBar
              className="-mb-4"
              summary={<BarSummary label={t("total")} value={t("totalCount", { count: plan.dates.length })} />}
            >
              <ConfirmDaysButton packageId={pkg.id} scheduleIds={days} first={first} homeHref={home} disabled={plan.dates.length === 0} />
            </StickyActionBar>
          </div>
        </>
      );
    }
    failure = preview.code;
  }

  const sessions = (pkg.sessions_total ?? 0) + pkg.bonus_sessions - pkg.sessions_used - pkg.sessions_lost;
  const holidays = o.first_from && o.first_to ? await listHolidays(pkg.branch_id, o.first_from, o.first_to) : [];

  return (
    <>
      <FocusHeader title={t("title")} backHref={home} />
      <div className="flex flex-1 flex-col gap-5">
        <PickStepper step={1} />
        {failure ? <ErrorBox title={t("failedTitle")} body={tc(errorKey(failure))} /> : null}
        {child}
        {o.queued || !o.first_from || !o.first_to ? (
          <EmptyState icon={CalendarClock} title={t("queuedTitle")} description={t("queued")} action={back} />
        ) : o.schedules.length === 0 ? (
          <EmptyState title={t("noClasses", { name: childName })} description={t("noClassesHint")} action={back} />
        ) : (
          <PickDaysForm
            packageId={pkg.id}
            childName={childName}
            branchName={pkg.branch_name}
            daysToPick={o.days_to_pick}
            sessions={sessions}
            durationDays={pkg.duration_days}
            age={o.age}
            firstFrom={o.first_from}
            firstTo={o.first_to}
            schedules={o.schedules}
            holidays={holidays}
            initialDays={days}
            initialFirst={first}
          />
        )}
      </div>
    </>
  );
}

export default function PickDaysPage(props: React.ComponentProps<typeof PickDaysPageContent>) {
  return (
    <PendingArea fallback={<PageSkeleton kind="focus" />}>
      <PickDaysPageContent {...props} />
    </PendingArea>
  );
}
