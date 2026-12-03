import { RegistrationWorkspace, type RegistrationTab } from "@/features/students/components/registration-workspace";
import { requireRole, STAFF_ROLES } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** D4 · ใบสมัคร with one application chosen (also the target of "อนุมัติเป็นนักเรียน" → #approve). */
export default async function RegistrationReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireRole(...STAFF_ROLES);
  const { id } = await params;
  const { tab } = await searchParams;
  const current: RegistrationTab = tab === "trial" || tab === "all" ? tab : "new";
  return <RegistrationWorkspace tab={current} selectedId={UUID.test(id) ? id : null} />;
}
