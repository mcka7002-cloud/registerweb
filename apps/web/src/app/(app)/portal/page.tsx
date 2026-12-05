import Link from "next/link";
import { UserPlus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { OrderNotice } from "@/features/payments/components/pending-order-notice";
import { ParentInjuryCard } from "@/features/injury/components/parent-injury-card";
import { ParentNotices } from "@/features/notices/components/parent-notices";
import { ConsentSection } from "@/features/portal/components/consent-section";
import { NoStudentScreen } from "@/features/portal/components/no-student";
import { ClassesCard, ExamCard, StudentSummaryCard } from "@/features/portal/components/student-card";
import { StudentSwitcher } from "@/features/portal/components/student-switcher";
import { WaitingCard } from "@/features/portal/components/waiting-card";
import { loadPortal } from "@/features/portal/queries";
import { getStudentConsents } from "@/features/register/consent-queries";
import { listMyRegistrations } from "@/features/register/queries";
import { requireRole } from "@/lib/auth";

/**
 * M2 · ข้อมูลนักเรียน (Figma 186:307, M2b 213:765 with a rejected slip, M7 with the consents). One student at a time; the switcher picks
 * which (`?s=<student id>`). No linked student and nothing waiting = M1b (219:728).
 */
export default async function PortalPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const me = await requireRole("customer");
  const [{ s: selectedId }, t] = await Promise.all([searchParams, getTranslations("portal")]);
  const [students, registrations] = await Promise.all([loadPortal(me.id), listMyRegistrations(me.id)]);
  const waiting = registrations.filter((r) => r.status === "pending" || r.status === "trial_booked");

  if (students.length === 0 && waiting.length === 0) return <NoStudentScreen email={me.email} />;

  if (students.length === 0) {
    return (
      <div className="flex flex-col gap-4 pb-2">
        <PageHeader title={t("title")} className="mb-0" />
        <WaitingCard items={waiting} />
        <Button asChild variant="outline" size="lg" className="w-full">
          <Link href="/register">
            <UserPlus /> {t("registerNew")}
          </Link>
        </Button>
      </div>
    );
  }

  const current = students.find((s) => s.id === selectedId) ?? students[0];
  const consents = await getStudentConsents(current.id);
  return (
    <div className="flex flex-col gap-4 pb-2">
      <h1 className="sr-only">{t("title")}</h1>
      <StudentSwitcher students={students} currentId={current.id} />
      <ParentNotices studentId={current.id} />
      <ParentInjuryCard studentId={current.id} />
      <StudentSummaryCard student={current} />
      {current.order ? (
        <OrderNotice
          status={current.order.status}
          total={current.order.total}
          createdAt={current.order.createdAt}
          reason={current.order.rejectReason}
          href={`/portal/buy/${current.id}`}
        />
      ) : null}
      {current.classesRequired ? <ExamCard done={current.examCounter} required={current.classesRequired} /> : null}
      <ClassesCard student={current} />
      <ConsentSection studentId={current.id} adult={current.adult} consents={consents} />
      {waiting.length > 0 ? <WaitingCard items={waiting} /> : null}
    </div>
  );
}
