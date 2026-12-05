import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { getRoster } from "@/features/attendance/queries";
import { formatPhone, phoneDigits } from "@/features/contact/phone";
import { InjuryForm, type InjuryStudentOption } from "@/features/injury/components/injury-form";
import { bkkParts, callee } from "@/features/injury/format";
import { getContacts } from "@/features/injury/queries";
import { thaiWeekdayDate } from "@/features/students/format";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { timeRange } from "@/lib/class-label";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * T5 · บันทึกการบาดเจ็บ (Figma 344:2594), opened from the class list (T1e). The children to pick are the ones booked or
 * checked in to this class, as `record_injury` requires. Phone layout with the tab bar; a narrow column on desktop.
 */
export default async function InjuryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ student?: string }>;
}) {
  const me = await requireRole(...STAFF_ROLES);
  const [{ id }, { student: wanted }] = await Promise.all([params, searchParams]);
  const [t, tc] = await Promise.all([getTranslations("injury"), getTranslations()]);
  const roster = UUID.test(id) ? await getRoster(id) : null;
  const inBranch = roster != null && (me.role === "admin" || me.branchIds.includes(roster.session.branch_id));

  if (!roster || !inBranch || roster.session.cancelled) {
    return (
      <>
        <PageHeader title={t("title")} />
        <EmptyState
          title={t("notFound")}
          action={
            <Button asChild variant="outline" size="lg">
              <Link href="/staff/sessions">{t("backToClasses")}</Link>
            </Button>
          }
        />
      </>
    );
  }

  const { session } = roster;
  const time = timeRange(tc, session.starts_at, session.ends_at);
  const students = roster.rows
    .filter((r) => r.bookingStatus !== null || r.attendances.some((a) => !a.voided_at))
    .flatMap((r) => (r.student ? [r.student] : []));
  const contacts = await getContacts(students.map((s) => s.id));
  const options: InjuryStudentOption[] = students.map((s) => {
    const contact = contacts.get(s.id) ?? null;
    const phone = contact?.phone ? phoneDigits(contact.phone) : "";
    return {
      id: s.id,
      label: s.nickname ? t("studentOption", { nickname: s.nickname, name: s.name }) : s.name,
      name: s.nickname ?? s.name,
      call: phone ? { label: t("callTo", { who: callee(t, contact), phone: formatPhone(phone) }), phone } : null,
    };
  });
  const now = bkkParts(new Date());
  const defaultTime = session.class_date === now.date ? now.time : session.starts_at.slice(0, 5);

  return (
    <div className="mx-auto w-full max-w-xl">
      <Link
        href={`/staff/sessions/${session.id}`}
        className="-mt-1 mb-3 flex min-h-11 w-fit items-center gap-1 rounded-sm text-meta text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <ChevronLeft className="size-[18px]" aria-hidden /> {t("backToClass", { time })}
      </Link>
      <PageHeader title={t("title")} description={t("subtitle", { date: thaiWeekdayDate(session.class_date), branch: session.branchName })} className="mb-4" />
      {options.length === 0 ? (
        <EmptyState title={t("noStudents")} description={t("noStudentsHint")} />
      ) : (
        <InjuryForm
          sessionId={session.id}
          classDate={session.class_date}
          defaultOccurredTime={defaultTime}
          students={options}
          initialStudentId={options.some((o) => o.id === wanted) ? wanted : undefined}
        />
      )}
    </div>
  );
}
