import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { loadPortal } from "@/features/portal/queries";
import { requireRole } from "@/lib/auth";

/** "บัตรนักเรียน" tab: one student opens the card straight away; several get a list to choose from. */
export default async function PortalCardIndexPage() {
  const me = await requireRole("customer");
  const [t, students] = await Promise.all([getTranslations("card"), loadPortal(me.id)]);
  if (students.length === 1) redirect(`/portal/card/${students[0].id}`);

  return (
    <>
      <PageHeader title={t("title")} description={students.length > 0 ? t("chooseStudent") : undefined} />
      {students.length === 0 ? (
        <EmptyState title={t("noStudents")} />
      ) : (
        <ul className="grid gap-3">
          {students.map((s) => (
            <li key={s.id}>
              <Link
                href={`/portal/card/${s.id}`}
                className="flex min-h-14 items-center gap-3 rounded-xl border bg-card px-5 py-4 hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[1.0625rem] font-semibold">{s.fullName}</span>
                  <span className="block text-meta text-muted-foreground">
                    {s.code}
                    {s.branchName ? ` · ${s.branchName}` : ""}
                  </span>
                </span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
