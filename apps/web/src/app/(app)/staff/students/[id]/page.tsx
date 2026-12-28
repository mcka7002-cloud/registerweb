import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Check, ChevronLeft, ImageOff, Phone, User } from "lucide-react";
import { classesToExam, daysBetween, weekStart } from "@registerweb/domain";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { StatusPill, type StatusTone } from "@/components/ui/status-pill";
import { CheckinSheet } from "@/features/attendance/components/checkin-sheet";
import { listSessions } from "@/features/attendance/queries";
import { hhmm, showStaffCheckin } from "@/features/attendance/shared";
import { BeltBadge } from "@/features/belts/belt";
import { beltTag } from "@/features/belts/labels";
import { BookSessionsDialog } from "@/features/booking/components/book-sessions-dialog";
import { RegularClassCard } from "@/features/booking/components/regular-class-card";
import { CancelBookingButton } from "@/features/booking/components/cancel-booking-button";
import { listBookingsFrom, listUpcomingSessions, type SessionOption } from "@/features/booking/queries";
import { GrantButton } from "@/features/makeup/components/grant-button";
import { LeaveButton } from "@/features/makeup/components/leave-button";
import { RightsCard } from "@/features/makeup/components/rights-card";
import { canLeave, shortDay } from "@/features/makeup/dates";
import { listLostClasses, listRights } from "@/features/makeup/queries";
import { ParentAccounts } from "@/features/claim/components/parent-accounts";
import { PhoneHistoryNote } from "@/features/contact/components/phone-history-note";
import { formatPhone } from "@/features/contact/phone";
import { MoveBranchButton } from "@/features/move/components/move-branch-button";
import { isAdult } from "@/features/register/age";
import { getStudentConsents } from "@/features/register/consent-queries";
import { getStudentExtras } from "@/features/students/detail-queries";
import { ConsentList } from "@/features/students/components/consent-list";
import { EditStudentDialog } from "@/features/students/components/edit-student-dialog";
import { PaperConsentDialog } from "@/features/students/components/paper-consent-dialog";
import { getStudentPhotoPath, StudentPhoto } from "@/features/students/components/student-photo";
import { ageInYears, thaiWeekdayDate } from "@/features/students/format";
import { getStudent, listStudentPackages } from "@/features/students/queries";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { packageLabel, sessionKind } from "@/lib/class-label";
import { currentPackage } from "@/lib/current-package";
import { cn, formatThaiDate, todayInBangkok } from "@/lib/utils";
import { waitingPackageIds } from "@/lib/waiting-packages";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PKG_TONE: Record<string, StatusTone> = { active: "ok", expired: "danger", void: "neutral" };
const timeBkk = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Bangkok" }).format(new Date(iso));
const dayBkk = (iso: string) => thaiWeekdayDate(todayInBangkok(new Date(iso)));

function Stat({ label, value, sub, subTone }: { label: string; value: string; sub: string; subTone?: "danger" }) {
  return (
    <div className="grid min-w-0 content-start gap-0.5 px-6 py-1">
      <p className="text-meta text-muted-foreground">{label}</p>
      <p className="font-heading text-[26px] leading-[1.35] font-medium tabular-nums">{value}</p>
      <p className={cn("text-meta", subTone === "danger" ? "font-semibold text-primary" : "text-muted-foreground")}>{sub}</p>
    </div>
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-[7px] text-label">
      <span className="min-w-0 flex-1 text-muted-foreground">{label}</span>
      <span className="max-w-[60%] text-right font-medium break-words">{children}</span>
    </div>
  );
}

/** D3 · ข้อมูลนักเรียน: profile header with the four actions, key numbers, packages, bookings, check-ins, parents, info, consents. */
export default async function StudentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ template?: string }>;
}) {
  const me = await requireRole(...STAFF_ROLES);
  const { id } = await params;
  const { template: recommendedTemplateId } = await searchParams;
  const [t, tb, tc, ta, tm] = await Promise.all([
    getTranslations("students"),
    getTranslations("booking"),
    getTranslations(),
    getTranslations("attendance.today"),
    getTranslations("makeup"),
  ]);
  const student = UUID.test(id) ? await getStudent(id) : null;

  if (!student) {
    return (
      <>
        <PageHeader title={t("list.title")} />
        <EmptyState
          title={t("detail.notFound")}
          action={
            <Button asChild variant="outline">
              <Link href="/staff/students">{tc("actions.back")}</Link>
            </Button>
          }
        />
      </>
    );
  }

  const today = todayInBangkok();
  const [packages, weekBookings, photoPath, todaySessions, consents, rights, lost] = await Promise.all([
    listStudentPackages(student.id),
    // From Monday, because the weekly limit also counts the classes of this week that are over.
    listBookingsFrom(student.id, weekStart(today)),
    getStudentPhotoPath(student.id),
    listSessions(me, today, 0),
    getStudentConsents(student.id),
    listRights(student.id),
    listLostClasses(student.id),
  ]);
  const extras = await getStudentExtras(
    student.id,
    packages.map((p) => p.order_item_id).filter((x): x is string => x != null),
  );

  const bookings = weekBookings.filter((b) => b.class_date >= today);
  const activePackages = packages.filter((p) => p.status === "active");
  const current = currentPackage(activePackages);
  const waiting = await waitingPackageIds(
    activePackages.length > 1 ? activePackages.filter((p) => p.starts_on === null).map((p) => p.id) : [],
    today,
  );
  const branchIds = [...new Set(activePackages.map((p) => p.branch_id))];
  const sessionsByBranch: Record<string, SessionOption[]> = Object.fromEntries(
    await Promise.all(branchIds.map(async (b) => [b, await listUpcomingSessions(b, today)] as const)),
  );
  const pkgLabel = (p: (typeof packages)[number]) =>
    packageLabel(tc, { class_types: p.class_types, sessions: p.sessions_total, days: p.duration_days });
  // A class that already has a right (also an expired one) cannot be granted again.
  const missed = lost.filter((b) => !rights.some((r) => r.booking_id === b.id)).slice(0, 3);
  // Unlimited packages have no make-up rights (answer 91).
  const limited = (pid: string) => packages.some((p) => p.id === pid && p.sessions_total != null);
  const packageName = (pid: string) => {
    const p = packages.find((x) => x.id === pid);
    return p ? pkgLabel(p) : "";
  };

  // "เช็คชื่อแทน" for today's booked class, when the caller may check in for that class.
  const todayBooking = bookings.find((b) => b.class_date === today && b.status === "booked");
  const todaySession = todayBooking ? todaySessions.find((s) => s.id === todayBooking.class_session_id) : undefined;
  const canCheckinToday = todaySession ? showStaffCheckin(me, todaySession) : false;

  const expiry = student.membership_expires_on;
  const membershipDue = !expiry || expiry < today;
  const fullName = `${student.first_name} ${student.last_name}`;
  const display = student.nickname ? `${fullName} (${student.nickname})` : fullName;
  const sellHref = `/staff/students/${student.id}/sell${recommendedTemplateId ? `?template=${recommendedTemplateId}` : ""}`;
  const examLeft = student.classesRequired ? classesToExam(student.exam_counter, student.classesRequired) : null;
  const genderText = student.gender && t.has(`genders.${student.gender}`) ? t(`genders.${student.gender}`) : (student.gender ?? "–");

  return (
    <>
      <Link
        href="/staff/students"
        className="mb-6 flex w-fit items-center gap-1 rounded-sm text-meta text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <ChevronLeft className="size-[18px]" aria-hidden /> {t("detail.back")}
      </Link>

      <section className="mb-6 flex flex-col gap-5 xl:flex-row xl:items-center">
        <div className="flex min-w-0 flex-1 flex-col gap-5 sm:flex-row sm:items-center">
          {student.belt ? (
            <BeltBadge
              rankId={student.beltRankId}
              name={student.belt}
              className="w-[120px] shrink-0"
              tag={beltTag(student.beltRankId, {
                start: t("beltTag.start"),
                gup: (n) => t("beltTag.gup", { n }),
                dan: (n) => t("beltTag.dan", { n }),
              })}
            />
          ) : null}
          <div className="grid min-w-0 gap-0.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-title-sm lg:text-title">{display}</h1>
              {!extras.publishConsent ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-warning-foreground bg-warning px-2.5 py-1 text-meta font-semibold text-warning-foreground">
                  <ImageOff className="size-4" aria-hidden />
                  {t("detail.noPhotoPublish")}
                </span>
              ) : null}
            </div>
            <p className="text-label text-muted-foreground">
              {[
                t("detail.meta", { code: student.code, branch: student.branch?.name ?? "" }),
                extras.createdAt ? t("detail.started", { date: formatThaiDate(todayInBangkok(new Date(extras.createdAt))) }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 xl:justify-end">
          <Button asChild variant="outline" size="lg">
            <Link href={`/staff/students/${student.id}/card`}>{t("detail.card")}</Link>
          </Button>
          <BookSessionsDialog
            studentId={student.id}
            birthDate={student.birth_date}
            today={today}
            packages={[...activePackages]
              .sort((a, b) => Number(b.id === current?.id) - Number(a.id === current?.id) || Number(waiting.has(a.id)) - Number(waiting.has(b.id)))
              .map((p) => ({
                id: p.id,
                branch_id: p.branch_id,
                name: pkgLabel(p),
                // open rights hold a session each, so they cannot be booked again
                remaining: p.remaining == null ? null : p.remaining - rights.filter((r) => r.state === "open" && r.package_id === p.id).length,
                class_types: p.class_types,
                weekly_limit: p.weekly_limit,
                expires_on: p.expires_on,
                duration_days: p.duration_days,
                must_start_by: p.must_start_by,
                waiting: waiting.has(p.id),
              }))}
            sessionsByBranch={sessionsByBranch}
            bookings={weekBookings}
          />
          {todaySession && canCheckinToday ? (
            <CheckinSheet
              size="lg"
              sessionId={todaySession.id}
              studentId={student.id}
              studentLabel={student.nickname ?? fullName}
              classTime={ta("classTime", { time: `${hhmm(todaySession.starts_at)}–${hhmm(todaySession.ends_at)}` })}
            />
          ) : null}
          <Button asChild size="lg">
            <Link href={sellHref}>{tc("sales.sell")}</Link>
          </Button>
        </div>
      </section>

      <section aria-label={t("detail.stats")} className="mb-6 grid gap-y-4 rounded-xl border bg-card py-5 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x">
        <Stat
          label={t("detail.statLeft")}
          value={
            current
              ? current.remaining == null
                ? t("detail.unlimited")
                : t("detail.statLeftOf", { left: current.remaining, total: (current.sessions_total ?? 0) + current.bonus_sessions })
              : "–"
          }
          sub={current ? pkgLabel(current) : t("detail.statNoPackage")}
        />
        <Stat
          label={t("detail.statExpiry")}
          value={current?.expires_on ? formatThaiDate(current.expires_on) : "–"}
          sub={
            !current
              ? "–"
              : current.expires_on
                ? daysBetween(today, current.expires_on) > 0
                  ? t("detail.statDaysLeft", { count: daysBetween(today, current.expires_on) })
                  : t("detail.statToday")
                : t("detail.statNotStarted", { date: formatThaiDate(current.must_start_by) })
          }
        />
        <Stat
          label={t("detail.statMembership")}
          value={expiry ? formatThaiDate(expiry) : "–"}
          sub={!expiry ? t("detail.membershipNone") : membershipDue ? t("detail.statMemberExpired") : t("detail.statMemberActive")}
          subTone={membershipDue ? "danger" : undefined}
        />
        <Stat
          label={t("detail.statExam")}
          value={examLeft == null ? "–" : examLeft > 0 ? t("detail.statExamLeft", { count: examLeft }) : t("detail.statExamReady")}
          sub={
            student.classesRequired
              ? t("detail.statExamDone", { done: Math.min(student.exam_counter, student.classesRequired), required: student.classesRequired })
              : t("detail.times", { count: student.exam_counter })
          }
        />
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 gap-6">
          <RegularClassCard studentId={student.id} />
          <section className="grid gap-3 rounded-xl border bg-card p-6" aria-labelledby="pkg-title">
            <h2 id="pkg-title" className="text-card-title font-semibold">
              {t("detail.packages")}
            </h2>
            {packages.length === 0 ? (
              <p className="text-label text-muted-foreground">{t("detail.noPackages")}</p>
            ) : (
              <div className="relative overflow-x-auto rounded-2xl border">
                <table className="w-full min-w-[540px] text-label">
                  <thead className="bg-muted text-left text-meta font-semibold text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-2 pl-4 font-semibold">{t("detail.pkgCol")}</th>
                      <th className="px-2 py-2.5 text-right font-semibold">{t("detail.usedCol")}</th>
                      <th className="px-2 py-2.5 font-semibold">{t("detail.startCol")}</th>
                      <th className="px-2 py-2.5 font-semibold">{t("detail.expiryCol")}</th>
                      <th className="px-2 py-2.5 font-semibold">{t("detail.statusCol")}</th>
                      <th className="py-2.5 pr-4 pl-2">
                        <span className="sr-only">{t("detail.receipt")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {packages.map((p) => {
                      const doc = p.order_item_id ? extras.receipts[p.order_item_id] : undefined;
                      return (
                        <tr key={p.id} className="border-t">
                          <td className="py-3.5 pr-2 pl-4 font-medium">
                            {pkgLabel(p)}
                            {p.weekly_limit || p.carried_over ? (
                              <span className="block text-meta font-normal text-muted-foreground">
                                {[p.weekly_limit ? tc("package.perWeek", { count: p.weekly_limit }) : null, p.carried_over ? tc("package.carriedOver") : null]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-2 py-3.5 text-right whitespace-nowrap tabular-nums">
                            {p.sessions_total == null ? p.sessions_used : `${p.sessions_used} / ${p.sessions_total + p.bonus_sessions}`}
                            {p.sessions_total != null && p.sessions_lost > 0 && (
                              <span className="block text-xs text-muted-foreground">{t("detail.lostCount", { count: p.sessions_lost })}</span>
                            )}
                          </td>
                          <td className="px-2 py-3.5 text-muted-foreground">{p.starts_on ? formatThaiDate(p.starts_on) : t("detail.notStartedShort")}</td>
                          <td className="px-2 py-3.5 text-muted-foreground">{p.expires_on ? formatThaiDate(p.expires_on) : "–"}</td>
                          <td className="px-2 py-3.5">
                            {waiting.has(p.id) ? (
                              <StatusPill tone="warn">{tc("package.waiting")}</StatusPill>
                            ) : (
                              <StatusPill tone={PKG_TONE[p.status] ?? "neutral"}>{t(`detail.packageStatus.${p.status}`)}</StatusPill>
                            )}
                          </td>
                          <td className="py-3.5 pr-4 pl-2 text-right">
                            {doc ? (
                              <Link href={`/receipts/${doc}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                                {t("detail.receipt")}
                              </Link>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="grid gap-1 rounded-xl border bg-card p-6" aria-labelledby="booking-title">
            <h2 id="booking-title" className="text-card-title font-semibold">
              {tb("upcoming")}
            </h2>
            {bookings.length === 0 ? (
              <p className="py-2 text-label text-muted-foreground">{tb("noBookings")}</p>
            ) : (
              <ul className="divide-y">
                {bookings.map((b) => {
                  const date = formatThaiDate(b.class_date, { weekday: "short", day: "numeric", month: "short" });
                  const time = `${hhmm(b.starts_at)}–${hhmm(b.ends_at)}`;
                  return (
                    <li key={b.id} className="flex flex-wrap items-center gap-3 py-2.5 text-label">
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{date}</span> <span className="tabular-nums">{time}</span>
                        <span className="block text-meta text-muted-foreground">
                          {sessionKind(tc, b)} · {packageName(b.student_package_id)}
                          {b.is_makeup ? ` · ${tm("makeupClass")}` : ""}
                        </span>
                      </span>
                      <StatusPill tone={b.status === "booked" ? "warn" : b.status === "attended" ? "ok" : "neutral"}>
                        {tb(`statuses.${b.status}`)}
                      </StatusPill>
                      {b.status === "booked" ? (
                        canLeave(b.class_date, today) ? (
                          <LeaveButton bookingId={b.id} day={shortDay(b.class_date)} label={tm("leaveFor")} />
                        ) : !b.is_makeup && limited(b.student_package_id) ? (
                          <GrantButton bookingId={b.id} line={`${date} ${time}`} />
                        ) : null
                      ) : null}
                      {b.status === "booked" ? (
                        <CancelBookingButton studentId={student.id} bookingId={b.id} label={tb("cancelConfirm", { date, time })} />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {missed.length > 0 ? (
            <section className="grid gap-1 rounded-xl border bg-card p-6" aria-labelledby="missed-title">
              <h2 id="missed-title" className="text-card-title font-semibold">
                {tm("missed")}
              </h2>
              <ul className="divide-y">
                {missed.map((b) => {
                  const line = `${shortDay(b.class_date)} ${hhmm(b.starts_at)}–${hhmm(b.ends_at)}`;
                  return (
                    <li key={b.id} className="flex flex-wrap items-center gap-3 py-2.5 text-label">
                      <span className="min-w-0 flex-1">
                        <span className="font-medium tabular-nums">{line}</span>
                        <span className="block text-meta text-muted-foreground">
                          {tm(b.status === "absent" ? "missedAbsent" : "missedLeave")}
                        </span>
                      </span>
                      <GrantButton bookingId={b.id} line={line} />
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          <RightsCard rights={rights} studentId={student.id} staff />

          <section className="grid gap-1 rounded-xl border bg-card p-6" aria-labelledby="checkin-title">
            <h2 id="checkin-title" className="text-card-title font-semibold">
              {t("detail.checkins")}
            </h2>
            {extras.checkins.length === 0 ? (
              <p className="py-2 text-label text-muted-foreground">{t("detail.noCheckins")}</p>
            ) : (
              <ul>
                {extras.checkins.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 border-b py-2.5">
                    <Check className="size-[18px] shrink-0 text-success-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 text-label font-medium">{dayBkk(c.recordedAt)}</span>
                    <span className="text-meta text-muted-foreground tabular-nums">{t("detail.timeAt", { time: timeBkk(c.recordedAt) })}</span>
                    <span className="text-meta text-muted-foreground">{c.method === "scan" ? t("detail.kiosk") : (c.recordedBy ?? "–")}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="grid gap-6">
          <section className="grid gap-3 rounded-xl border bg-card p-6" aria-labelledby="guardian-title">
            <h2 id="guardian-title" className="text-card-title font-semibold">
              {t("detail.guardians")}
            </h2>
            {student.guardians.length === 0 ? (
              <p className="text-label text-muted-foreground">{t(isAdult(student.birth_date, today) ? "detail.noGuardiansAdult" : "detail.noGuardians")}</p>
            ) : (
              student.guardians.map((g) => (
                <div key={g.id} className="grid gap-2">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden>
                      <User className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-label font-semibold">
                        {g.full_name}
                        {g.nickname ? ` (${g.nickname})` : ""}
                      </p>
                      <p className="text-meta text-muted-foreground">{g.relation}</p>
                    </div>
                  </div>
                  {g.phones.map((ph, n) => (
                    <a key={ph} href={`tel:${ph}`} className="flex w-fit items-center gap-2.5 text-label hover:underline">
                      <Phone className="size-[18px] text-muted-foreground" aria-hidden /> {formatPhone(ph)}
                      {n === 0 && g.phones.length > 1 ? <StatusPill tone="neutral">{t("detail.mainPhone")}</StatusPill> : null}
                    </a>
                  ))}
                  <PhoneHistoryNote studentId={student.id} guardianId={g.id} />
                </div>
              ))
            )}
            <ParentAccounts studentId={student.id} studentName={display} accounts={extras.accounts} />
          </section>

          <section className="grid gap-1 rounded-xl border bg-card p-6" aria-labelledby="personal-title">
            <div className="flex items-center gap-2">
              <h2 id="personal-title" className="min-w-0 flex-1 text-card-title font-semibold">
                {t("detail.personal")}
              </h2>
              <EditStudentDialog studentId={student.id} student={student} healthConsent={student.health_consent_at != null} />
            </div>
            <StudentPhoto path={photoPath} alt={fullName} className="my-2 size-24 rounded-2xl" />
            <InfoRow label={t("fields.birth_date")}>
              {t("detail.birthAge", { date: formatThaiDate(student.birth_date), years: ageInYears(student.birth_date, today) })}
            </InfoRow>
            <InfoRow label={t("fields.gender")}>{genderText}</InfoRow>
            <InfoRow label={t("fields.nickname")}>{student.nickname ?? "–"}</InfoRow>
            <InfoRow label={t("detail.nameEn")}>
              {[student.first_name_en, student.last_name_en].filter(Boolean).join(" ") || "–"}
            </InfoRow>
            <InfoRow label={t("fields.height_cm")}>{student.height_cm ?? "–"}</InfoRow>
            <InfoRow label={t("fields.weight_kg")}>{student.weight_kg ?? "–"}</InfoRow>
            <InfoRow label={t("fields.uniform_size")}>{student.uniform_size ?? "–"}</InfoRow>
            <InfoRow label={t("fields.medical_notes")}>{student.medical_notes ?? "–"}</InfoRow>
            {student.phone ? <InfoRow label={t("fields.phone")}>{student.phone}</InfoRow> : null}
            <InfoRow label={t("fields.emergency_name")}>
              {student.emergency_name ?? "–"}
              {student.emergency_phone ? ` · ${student.emergency_phone}` : ""}
            </InfoRow>
            <InfoRow label={t("detail.branch")}>{student.branch?.name ?? "–"}</InfoRow>
            {me.role === "admin" ? (
              <MoveBranchButton
                studentId={student.id}
                studentName={fullName}
                branchId={student.branch_id}
                branchName={student.branch?.name ?? ""}
                packages={activePackages.filter((p) => p.remaining !== 0).map((p) => ({ id: p.id, label: pkgLabel(p), remaining: p.remaining }))}
                upcomingBookings={bookings.filter((b) => b.status === "booked").length}
              />
            ) : null}
          </section>

          <section className="grid gap-2 rounded-xl border bg-card p-6" aria-labelledby="consent-title">
            <h2 id="consent-title" className="text-card-title font-semibold">
              {t("consent.title")}
            </h2>
            <ConsentList on="student" consents={consents} />
            <PaperConsentDialog studentId={student.id} />
          </section>
        </div>
      </div>
    </>
  );
}
