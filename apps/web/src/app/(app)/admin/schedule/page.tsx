import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea } from "@/components/pending-nav";
import { StatusPill } from "@/components/ui/status-pill";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BranchPicker } from "@/features/admin/components/branch-picker";
import { DataTable, TD, TH } from "@/features/admin/components/data-table";
import {
  AddScheduleDialog,
  EditScheduleDialog,
  GenerateSessionsButton,
  ToggleScheduleButton,
} from "@/features/admin/components/schedule-controls";
import { listBranchOptions, listSchedules, upcomingSessionSummary } from "@/features/admin/queries";
import { requireRole } from "@/lib/auth";
import { ageGroupText } from "@/lib/class-label";
import { cn, formatThaiDate, todayInBangkok } from "@/lib/utils";

/** ตารางเรียน (Figma D9): weekly classes per branch with their type and age group, and "สร้างคลาส 4 สัปดาห์ข้างหน้า". */
export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  await requireRole("admin");
  const [t, tc] = await Promise.all([getTranslations("admin.schedule"), getTranslations()]);
  const branches = await listBranchOptions();
  if (branches.length === 0) {
    return (
      <>
        <PageHeader title={t("title")} />
        <EmptyState title={t("noBranch")} />
      </>
    );
  }

  const { branch } = await searchParams;
  const branchId = branches.find((b) => b.id === branch)?.id ?? branches[0].id;
  const today = todayInBangkok();
  const [schedules, summary] = await Promise.all([listSchedules(branchId), upcomingSessionSummary(branchId, today)]);

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<BranchPicker branches={branches} value={branchId} label={t("branch")} />}
      />
      <PendingArea fallback={<PageSkeleton kind="panel" />}>
        <div className="grid gap-6">
          <section className="flex flex-col gap-4 rounded-2xl border bg-card p-6 md:flex-row md:items-center">
            <p className="flex-1 text-label text-muted-foreground">
              {t("upcoming", { count: summary.count })}
              {summary.lastDate ? ` ${t("upcomingUntil", { date: formatThaiDate(summary.lastDate) })}` : null}
            </p>
            <div className="flex flex-wrap gap-3">
              <AddScheduleDialog branchId={branchId} />
              <GenerateSessionsButton branchId={branchId} />
            </div>
          </section>
          {schedules.length === 0 ? (
            <EmptyState title={t("empty")} />
          ) : (
            <DataTable>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className={TH}>{t("weekday")}</TableHead>
                  <TableHead className={TH}>{t("time")}</TableHead>
                  <TableHead className={TH}>{t("classType")}</TableHead>
                  <TableHead className={TH}>{t("ageGroup")}</TableHead>
                  <TableHead className={cn(TH, "text-right")}>{t("capacity")}</TableHead>
                  <TableHead className={TH}>{t("status")}</TableHead>
                  <TableHead className={TH}>
                    <span className="sr-only">{t("disable")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className={cn(TD, "font-medium")}>{t(`days.${s.weekday}`)}</TableCell>
                    <TableCell className={cn(TD, "tabular-nums")}>
                      {s.starts_at.slice(0, 5)}–{s.ends_at.slice(0, 5)}
                    </TableCell>
                    <TableCell className={cn(TD, "font-medium")}>{tc(`classType.${s.class_type}`)}</TableCell>
                    <TableCell className={cn(TD, "text-muted-foreground")}>{ageGroupText(tc, s.age_min, s.age_max)}</TableCell>
                    <TableCell className={cn(TD, "text-right tabular-nums text-muted-foreground")}>
                      {s.capacity ?? t("unlimited")}
                    </TableCell>
                    <TableCell className={TD}>
                      <StatusPill tone={s.is_active ? "ok" : "neutral"}>{s.is_active ? t("active") : t("inactive")}</StatusPill>
                    </TableCell>
                    <TableCell className={cn(TD, "text-right")}>
                      <EditScheduleDialog schedule={s} />
                      <ToggleScheduleButton id={s.id} isActive={s.is_active} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </DataTable>
          )}
        </div>
      </PendingArea>
    </>
  );
}
