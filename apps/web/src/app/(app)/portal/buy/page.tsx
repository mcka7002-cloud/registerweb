import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { FocusHeader } from "@/components/focus-header";
import { StudentAvatar } from "@/features/portal/components/student-card";
import { loadPortal } from "@/features/portal/queries";
import { requireRole } from "@/lib/auth";

/** "เปลี่ยนคน" on step 1 lands here: pick which student to buy for (one student goes straight to their purchase). */
export default async function BuyChooseStudentPage() {
  const me = await requireRole("customer");
  const [t, students] = await Promise.all([getTranslations("payments.buy"), loadPortal(me.id)]);
  if (students.length === 1) redirect(`/portal/buy/${students[0].id}`);

  return (
    <>
      <FocusHeader title={t("title")} backHref="/portal" />
      {students.length === 0 ? (
        <EmptyState title={t("noStudents")} />
      ) : (
        <div className="grid gap-3">
          <p className="text-label text-muted-foreground">{t("chooseStudent")}</p>
          <ul className="grid gap-2.5">
            {students.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/portal/buy/${s.id}`}
                  className="flex min-h-16 items-center gap-3 rounded-2xl border bg-card px-3.5 py-3 hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
                >
                  <StudentAvatar student={s} size="md" />
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate text-label font-semibold">{s.fullName}</span>
                    <span className="text-meta text-muted-foreground">
                      {s.code}
                      {s.branchName ? ` · ${s.branchName}` : ""}
                    </span>
                  </span>
                  <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
