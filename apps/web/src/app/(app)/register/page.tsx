import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { MyRegistrations } from "@/features/register/components/my-registrations";
import { RegistrationForm } from "@/features/register/components/registration-form";
import { listBranches, listMyRegistrations } from "@/features/register/queries";
import { requireRole } from "@/lib/auth";

/** M6 · ลงทะเบียนนักเรียนใหม่ (Figma 187:364). Applications already sent are listed under the form. */
export default async function RegisterPage() {
  const me = await requireRole();
  const t = await getTranslations("register");
  const [branches, mine] = await Promise.all([listBranches(), listMyRegistrations(me.id)]);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader title={t("title")} description={t("description")} className="mb-0 pt-1" />
      {branches.length === 0 ? <EmptyState title={t("noBranches")} /> : <RegistrationForm branches={branches} />}
      {mine.length > 0 ? <MyRegistrations items={mine} /> : null}
    </div>
  );
}
