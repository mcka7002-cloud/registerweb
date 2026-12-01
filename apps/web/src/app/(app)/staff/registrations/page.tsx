import { RegistrationWorkspace, type RegistrationTab } from "@/features/students/components/registration-workspace";
import { requireRole, STAFF_ROLES } from "@/lib/auth";

/** D4 · ใบสมัคร: list + the first application of the tab opened on the right. */
export default async function RegistrationsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireRole(...STAFF_ROLES);
  const { tab } = await searchParams;
  const current: RegistrationTab = tab === "trial" || tab === "all" ? tab : "new";
  return <RegistrationWorkspace tab={current} selectedId={null} />;
}
