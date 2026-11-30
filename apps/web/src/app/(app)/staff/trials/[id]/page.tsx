import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { FocusHeader } from "@/components/focus-header";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { ageInYears } from "@/features/students/format";
import { AssessmentForm } from "@/features/trial/components/assessment-form";
import { RejectTrialDialog } from "@/features/trial/components/reject-trial-dialog";
import { getTrialInfo, listTemplateOptions } from "@/features/trial/queries";
import { sessionTime } from "@/features/trial/shared";
import { requireRole } from "@/lib/auth";
import { formatThaiDate, todayInBangkok } from "@/lib/utils";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** T2 · ประเมินทดลองเรียน: who and when, the assessment form, then "ขั้นต่อไป" (approve or not) once it is saved. */
export default async function TrialAssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin", "branch_manager", "teacher");
  const { id } = await params;
  const t = await getTranslations("trial");
  const info = UUID.test(id) ? await getTrialInfo(id) : null;

  if (!info || info.status !== "trial_booked" || !info.session) {
    return (
      <>
        <FocusHeader title={t("assessTitle")} backHref="/staff/trials" desktopHidden />
        <PageHeader title={t("title")} />
        <EmptyState
          title={info ? t("notBooked") : t("notFound")}
          action={
            <Button asChild variant="outline" className="min-h-11">
              <Link href={info ? `/staff/registrations/${info.id}` : "/staff/trials"}>
                {info ? t("openRegistrations") : t("back")}
              </Link>
            </Button>
          }
        />
      </>
    );
  }

  const templates = await listTemplateOptions(info.branchId);
  const name = `${info.studentName || "–"}${info.nickname ? ` (${info.nickname})` : ""}`;
  const meta = [
    info.birthDate ? t("age", { years: ageInYears(info.birthDate, todayInBangkok()) }) : null,
    info.parentName ? t("parent", { name: info.parentName }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <FocusHeader title={t("assessTitle")} backHref="/staff/trials" desktopHidden />
      <PageHeader
        className="hidden lg:flex"
        title={t("assessTitle")}
        actions={
          <Button asChild variant="outline">
            <Link href="/staff/trials">{t("back")}</Link>
          </Button>
        }
      />
      <div className="mx-auto grid w-full max-w-2xl gap-[18px]">
        <section className="grid gap-0.5 rounded-2xl border bg-card p-4">
          <h2 className="font-heading text-lg font-medium">{name}</h2>
          {meta ? <p className="text-meta text-muted-foreground">{meta}</p> : null}
          <p className="text-meta">
            {t("when", {
              date: formatThaiDate(info.session.class_date, { weekday: "long", day: "numeric", month: "short", year: "numeric" }),
              time: sessionTime(info.session),
            })}
            {info.branchName ? <span className="text-muted-foreground"> · {info.branchName}</span> : null}
          </p>
        </section>

        <AssessmentForm
          registrationId={info.id}
          templates={templates}
          initial={info.notes}
          initialAttended={info.attendedAt != null}
        />

        {info.notes ? (
          <section className="grid gap-2.5 rounded-2xl bg-muted p-4" aria-labelledby="next-title">
            <h2 id="next-title" className="text-label font-semibold">
              {t("next.title")}
            </h2>
            <p className="text-meta text-muted-foreground">{t("next.description")}</p>
            <div className="flex flex-wrap gap-2.5">
              <RejectTrialDialog registrationId={info.id} />
              <Button asChild className="min-h-11 sm:min-h-10">
                <Link href={`/staff/registrations/${info.id}#approve`}>{t("next.approve")}</Link>
              </Button>
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}
