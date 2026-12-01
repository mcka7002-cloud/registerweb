import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { FocusHeader } from "@/components/focus-header";
import { StickyActionBar } from "@/components/sticky-action-bar";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { SellForm, SellProvider, SellSubmit, SellSummary } from "@/features/sales/components/sell-package-page";
import { getSaleContext } from "@/features/sales/queries";
import { getStudent, listStudentPackages } from "@/features/students/queries";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { todayInBangkok } from "@/lib/utils";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** T3 · ขายแพ็กเกจ (cash at the desk), a focus page on phones and desktop. `?template=` pre-selects a package. */
export default async function SellPackagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ template?: string }>;
}) {
  await requireRole(...STAFF_ROLES);
  const { id } = await params;
  const { template } = await searchParams;
  const t = await getTranslations("sales");
  const student = UUID.test(id) ? await getStudent(id) : null;
  const back = `/staff/students/${id}`;

  if (!student) {
    return (
      <>
        <FocusHeader title={t("sellTitle")} backHref="/staff/students" desktopHidden />
        <EmptyState
          title={t("notFound")}
          action={
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/staff/students">{t("back")}</Link>
            </Button>
          }
        />
      </>
    );
  }

  const [context, packages] = await Promise.all([getSaleContext(student.branch_id), listStudentPackages(student.id)]);
  const expiry = student.membership_expires_on;
  const membershipDue = !expiry || expiry < todayInBangkok();
  const regularTemplateId = packages.find((p) => p.template_id)?.template_id ?? null;
  const recommended = template && context.templates.some((x) => x.id === template) ? template : null;
  const name = `${student.first_name} ${student.last_name}${student.nickname ? ` (${student.nickname})` : ""}`;

  return (
    <SellProvider
      studentId={student.id}
      context={context}
      hasMembership={expiry != null}
      membershipDue={membershipDue}
      defaultTemplateId={recommended ?? regularTemplateId}
    >
      <FocusHeader title={t("sellTitle")} backHref={back} desktopHidden />
      <PageHeader
        className="hidden lg:mx-auto lg:flex lg:w-full lg:max-w-xl"
        title={t("sellTitle")}
        description={t("sellHint")}
        actions={
          <Button asChild variant="outline">
            <Link href={back}>{t("back")}</Link>
          </Button>
        }
      />
      <SellForm
        studentName={name}
        membershipExpiresOn={expiry}
        membershipDue={membershipDue}
        hasMembership={expiry != null}
        regularTemplateId={regularTemplateId}
        recommendedTemplateId={recommended}
        studentHref={back}
      />
      <StickyActionBar className="lg:mx-auto lg:w-full lg:max-w-[calc(36rem+2.5rem)] lg:rounded-t-xl lg:border-x" summary={<SellSummary />}>
        <SellSubmit />
      </StickyActionBar>
    </SellProvider>
  );
}
