import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { BrandLogo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { listKioskBranches } from "@/features/checkin/queries";
import { KioskStudents } from "@/features/kiosk-students/components/kiosk-students";
import { readList } from "@/features/kiosk-students/list";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";

/** "เพิ่มนักเรียนเดิม" on the check-in iPad (docs/kiosk-old-student/contracts.md). */
export default async function KioskStudentsPage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  const me = await requireRole("kiosk", ...STAFF_ROLES);
  const [t, app, { branch: branchParam }, branches] = await Promise.all([
    getTranslations("kioskStudents"),
    getTranslations("app"),
    searchParams,
    listKioskBranches(me),
  ]);
  const branch = branches.find((b) => b.id === branchParam) ?? (branches.length === 1 ? branches[0] : null);
  if (!branch) redirect("/kiosk");

  const res = await callRpc("kiosk_students", { p_branch: branch.id });
  const list = (res.ok ? readList(res.data) : null) ?? { enabled: false, items: [] };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between gap-4 border-b border-border bg-card px-8 py-4">
        <BrandLogo alt={app("logoAlt")} priority className="h-12" />
        <Button asChild variant="outline" size="lg">
          <Link href={`/kiosk?branch=${branch.id}`}>
            <ArrowLeft aria-hidden /> {t("back")}
          </Link>
        </Button>
      </header>
      <main className="flex flex-1 flex-col gap-6 px-8 py-8 md:px-14">
        <div className="grid gap-1">
          <h1 className="text-4xl leading-[1.35]">
            {t("title")} · {branch.name}
          </h1>
          <p className="text-xl text-muted-foreground">{t("lead")}</p>
        </div>
        <KioskStudents branchId={branch.id} initial={list} canDelete={me.role !== "kiosk"} />
      </main>
    </div>
  );
}
