import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRight, User } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea } from "@/components/pending-nav";
import { Button } from "@/components/ui/button";
import { SegmentedLinks } from "@/components/ui/segmented";
import { StatusPill, type StatusTone } from "@/components/ui/status-pill";
import { listBelts } from "@/features/claim/queries";
import { listCarryPackages } from "@/features/import/queries";
import { isAdult } from "@/features/register/age";
import { BookTrialDialog } from "@/features/trial/components/book-trial-dialog";
import { RejectTrialDialog } from "@/features/trial/components/reject-trial-dialog";
import { TrialBookingInline } from "@/features/trial/components/trial-booking-inline";
import { TrialSummary } from "@/features/trial/components/trial-summary";
import { getTrialInfo, listUpcomingSessions } from "@/features/trial/queries";
import { cn, formatThaiDate, formatThaiDateTimeText, todayInBangkok } from "@/lib/utils";
import { ageInYears } from "../format";
import { getRegistration, listRegistrationsForReview, type Guardian, type RegistrationListRow } from "../queries";
import { ApproveForm } from "./approve-form";
import { ConsentList } from "./consent-list";
import { StudentPhoto } from "./student-photo";

export type RegistrationTab = "new" | "trial" | "all";
const TAB_STATUS: Record<Exclude<RegistrationTab, "all">, string> = { new: "pending", trial: "trial_booked" };
const TONE: Record<string, StatusTone> = { pending: "warn", trial_booked: "gold", approved: "ok", rejected: "danger" };

const time = new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
const shortDate = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-[7px] text-label">
      <span className="min-w-0 flex-1 text-muted-foreground">{label}</span>
      <span className="max-w-[60%] text-right font-medium break-words">{children}</span>
    </div>
  );
}

/**
 * D4 · ใบสมัคร: tabs ใหม่ / นัดทดลองเรียนแล้ว / ทั้งหมด, the list on the left and the chosen application on the right —
 * student and parent facts, inline trial booking (or the booked trial and assessment link), "ไม่รับ", and the
 * approve form. Used by /staff/registrations and /staff/registrations/[id].
 */
export async function RegistrationWorkspace({ tab, selectedId }: { tab: RegistrationTab; selectedId: string | null }) {
  const [t, all] = await Promise.all([getTranslations("students"), listRegistrationsForReview()]);
  const counts = {
    new: all.filter((r) => r.status === "pending").length,
    trial: all.filter((r) => r.status === "trial_booked").length,
  };
  const inTab = (r: RegistrationListRow) => tab === "all" || r.status === TAB_STATUS[tab];
  const rows = all.filter(inTab);
  const selected = selectedId ? (all.find((r) => r.id === selectedId) ?? null) : (rows[0] ?? null);
  const tabHref = (k: RegistrationTab) => (k === "new" ? "/staff/registrations" : `/staff/registrations?tab=${k}`);
  const itemHref = (id: string) => `/staff/registrations/${id}${tab === "new" ? "" : `?tab=${tab}`}`;

  const today = todayInBangkok();
  const yesterday = todayInBangkok(new Date(Date.now() - 86_400_000));
  const when = (iso: string) => {
    const d = new Date(iso);
    const day = todayInBangkok(d);
    return day === today ? t("registrations.today", { time: time.format(d) }) : day === yesterday ? t("registrations.yesterday") : shortDate.format(d);
  };

  return (
    <>
      <PageHeader title={t("registrations.title")} description={t("registrations.description")} />
      <SegmentedLinks
        aria-label={t("registrations.tabs")}
        className="mb-6"
        items={[
          { href: tabHref("new"), active: tab === "new", label: t("registrations.tabNew", { count: counts.new }) },
          { href: tabHref("trial"), active: tab === "trial", label: t("registrations.tabTrial", { count: counts.trial }) },
          { href: tabHref("all"), active: tab === "all", label: t("registrations.tabAll") },
        ]}
      />

      <PendingArea fallback={<PageSkeleton kind="panel" />}>
        {rows.length === 0 && !selected ? (
          <EmptyState title={t("registrations.empty")} />
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
            <ul className="grid gap-2.5" aria-label={t("registrations.title")}>
              {rows.map((r) => {
                const active = r.id === selected?.id;
                return (
                  <li key={r.id}>
                    <Link
                      href={itemHref(r.id)}
                      scroll={false}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "grid gap-1 rounded-lg bg-card transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40",
                        active ? "border-2 border-foreground p-[15px]" : "border p-4 hover:bg-muted",
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-label font-semibold">{r.studentName || "–"}</span>
                        <StatusPill tone={TONE[r.status] ?? "neutral"}>{t(`registrations.pill.${r.status}`)}</StatusPill>
                      </span>
                      <span className="flex items-start gap-2 text-meta text-muted-foreground">
                        <span className="min-w-0 flex-1 truncate">{[r.parentName, r.branch].filter(Boolean).join(" · ")}</span>
                        <span className="shrink-0">{when(r.created_at)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {selected ? <RegistrationDetail id={selected.id} /> : <p className="text-label text-muted-foreground">{t("registrations.pick")}</p>}
          </div>
        )}
      </PendingArea>
    </>
  );
}

async function RegistrationDetail({ id }: { id: string }) {
  const [t, tt] = await Promise.all([getTranslations("students"), getTranslations("trial")]);
  const [reg, trial] = await Promise.all([getRegistration(id), getTrialInfo(id)]);
  if (!reg) return <EmptyState title={t("review.notFound")} />;

  const open = reg.status === "pending" || reg.status === "trial_booked";
  const oldStudent =
    open && reg.old_student
      ? await Promise.all([listBelts(), listCarryPackages(reg.branch_id)]).then(([belts, packages]) => ({ belts, packages }))
      : undefined;
  const sessions = open && trial ? await listUpcomingSessions(trial.branchId) : [];
  const recommendedTemplateId = trial?.notes?.recommended_template_id ?? null;
  const { guardians, photo_path, ...fields } = reg.payload;
  const p = reg.payload;
  const fullName = [p.first_name, p.last_name].filter(Boolean).join(" ") || "–";
  const title = p.nickname ? `${fullName} (${p.nickname})` : fullName;
  const hasPhoto = typeof photo_path === "string" && photo_path !== "";
  const g = (guardians as Guardian[] | undefined) ?? [];
  const today = todayInBangkok();
  const adult = isAdult(p.birth_date, today);
  const label = (k: string) => (t.has(`fields.${k}`) ? t(`fields.${k}`) : k);
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const show = (k: string, v: unknown) => {
    if (v == null || v === "") return "–";
    if (k === "gender" && typeof v === "string" && t.has(`genders.${v}`)) return t(`genders.${v}`);
    if (typeof v === "string" && ISO_DATE.test(v)) return formatThaiDate(v);
    return typeof v === "object" ? JSON.stringify(v) : String(v);
  };

  return (
    <article aria-label={title} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 rounded-xl border bg-card p-5 sm:p-7">
      <header className="flex flex-wrap items-center gap-4">
        {hasPhoto ? (
          <StudentPhoto path={photo_path as string} alt={fullName} className="size-[72px] rounded-full border-0" />
        ) : (
          <span className="flex size-[72px] shrink-0 items-center justify-center rounded-full bg-muted" aria-hidden>
            <User className="size-7 text-muted-foreground" />
          </span>
        )}
        <div className="grid min-w-[60%] flex-1 gap-0.5 sm:min-w-0">
          <h2 className="font-heading text-2xl font-medium">{title}</h2>
          <p className="text-meta text-muted-foreground">
            {t("review.sent", { date: formatThaiDateTimeText(reg.created_at) })} · {hasPhoto ? t("review.hasPhoto") : t("review.noPhoto")}
          </p>
        </div>
        <StatusPill tone={TONE[reg.status] ?? "neutral"}>{t(`registrations.pill.${reg.status}`)}</StatusPill>
        {open ? <RejectTrialDialog registrationId={reg.id} /> : null}
      </header>

      <div className="grid gap-6 md:grid-cols-2 md:gap-8">
        <section aria-labelledby={`stu-${reg.id}`}>
          <h3 id={`stu-${reg.id}`} className="text-meta font-semibold text-muted-foreground">
            {t("review.studentInfo")}
          </h3>
          <Row label={t("fields.birth_date")}>
            {p.birth_date ? t("detail.birthAge", { date: formatThaiDate(p.birth_date), years: ageInYears(p.birth_date, today) }) : "–"}
          </Row>
          <Row label={t("fields.gender")}>{show("gender", p.gender)}</Row>
          <Row label={t("review.branch")}>{reg.branch?.name ?? "–"}</Row>
          <Row label={t("fields.medical_notes")}>{show("medical_notes", p.medical_notes)}</Row>
          <ConsentList on="application" consents={reg.consents} />
        </section>
        <section aria-labelledby={`par-${reg.id}`}>
          <h3 id={`par-${reg.id}`} className="text-meta font-semibold text-muted-foreground">
            {t(adult ? "review.contacts" : "review.guardians")}
          </h3>
          {g.length > 0 ? null : adult ? (
            <Row label={t("review.guardians")}>{t("review.noneNeeded")}</Row>
          ) : (
            <Row label={t("review.parentName")}>–</Row>
          )}
          {g.map((x, i) => (
            <div key={i}>
              <Row label={g.length > 1 ? t("review.guardian", { n: i + 1 }) : t(adult ? "review.guardians" : "review.parentName")}>
                {x.full_name}
                {x.nickname ? ` (${x.nickname})` : ""}
                {x.relation ? <span className="block text-meta font-normal text-muted-foreground">{x.relation}</span> : null}
              </Row>
              {(x.phones ?? []).length > 0 ? <Row label={t("review.phone")}>{(x.phones ?? []).join(", ")}</Row> : null}
            </div>
          ))}
          {adult || p.phone ? <Row label={t("fields.phone")}>{show("phone", p.phone)}</Row> : null}
          {adult || p.emergency_name || p.emergency_phone ? (
            <>
              <Row label={t("fields.emergency_name")}>{show("emergency_name", p.emergency_name)}</Row>
              <Row label={t("fields.emergency_phone")}>{show("emergency_phone", p.emergency_phone)}</Row>
            </>
          ) : null}
          <div className="flex items-center gap-3 py-[7px] text-label">
            <span className="min-w-0 flex-1 text-muted-foreground">{t(adult ? "review.parentAccount" : "review.account")}</span>
            <StatusPill tone={reg.parent ? "ok" : "warn"}>{reg.parent ? t("review.accountLinked") : t("review.accountNone")}</StatusPill>
          </div>
          {reg.parent ? (
            <p className="text-right text-meta text-muted-foreground">
              {reg.parent.full_name} · {reg.parent.email}
            </p>
          ) : null}
        </section>
      </div>

      {open && trial && !reg.old_student ? (
        <section className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t pt-6" aria-labelledby={`trial-${reg.id}`}>
          <h3 id={`trial-${reg.id}`} className="text-card-title font-semibold">
            {tt("book.inlineTitle")}
          </h3>
          {reg.status === "pending" ? (
            <TrialBookingInline registrationId={reg.id} branchName={trial.branchName} sessions={sessions} />
          ) : (
            <>
              <TrialSummary info={trial} />
              <div className="flex flex-wrap gap-3">
                <BookTrialDialog
                  registrationId={reg.id}
                  branchName={trial.branchName}
                  sessions={sessions}
                  currentSessionId={trial.session?.id ?? null}
                />
                <Button asChild size="lg" variant="outline">
                  <Link href={`/staff/trials/${reg.id}`}>{trial.notes ? tt("editAssessment") : tt("assess")}</Link>
                </Button>
              </div>
            </>
          )}
          <Link
            href={reg.status === "trial_booked" ? `/staff/trials/${reg.id}` : "/staff/trials"}
            className="flex w-fit items-center gap-0.5 text-meta font-semibold text-primary underline-offset-4 hover:underline"
          >
            {tt("book.goAssess")} <ChevronRight className="size-4" aria-hidden />
          </Link>
        </section>
      ) : null}

      {open ? (
        <details id="approve" open={reg.status === "trial_booked" || reg.old_student} className="group scroll-mt-6 border-t pt-6">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-card-title font-semibold [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-5 transition-transform group-open:rotate-90" aria-hidden />
            {t("review.approveTitle")}
          </summary>
          <p className="mb-4 text-meta text-muted-foreground">{t(reg.old_student ? "review.approveHintOld" : "review.approveHint")}</p>
          <ApproveForm
            registrationId={reg.id}
            payload={reg.payload}
            healthConsent={reg.health_consent}
            recommendedTemplateId={recommendedTemplateId}
            oldStudent={oldStudent}
          />
        </details>
      ) : (
        <section className="grid gap-3 border-t pt-6">
          <h3 className="text-card-title font-semibold">{t("review.closed")}</h3>
          {reg.reject_reason ? (
            <p className="text-label">
              {t("review.rejectReason")}: {reg.reject_reason}
            </p>
          ) : null}
          {trial?.session ? <TrialSummary info={trial} /> : null}
          {reg.student_id ? (
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href={`/staff/students/${reg.student_id}`}>{t("review.openStudent")}</Link>
              </Button>
              {recommendedTemplateId ? (
                <Button asChild variant="outline">
                  <Link href={`/staff/students/${reg.student_id}/sell?template=${recommendedTemplateId}`}>
                    {tt("card.sellRecommended")}
                    {trial?.recommendedName ? ` · ${trial.recommendedName}` : ""}
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : null}
        </section>
      )}

      <details className="group border-t pt-6">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-label font-semibold [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-5 transition-transform group-open:rotate-90" aria-hidden />
          {t("review.allFields")}
        </summary>
        <StudentPhoto path={hasPhoto ? (photo_path as string) : null} alt={fullName} className="my-4" />
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-meta">
          {Object.entries(fields).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{label(k)}</dt>
              <dd className="break-words">{show(k, v)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </article>
  );
}
