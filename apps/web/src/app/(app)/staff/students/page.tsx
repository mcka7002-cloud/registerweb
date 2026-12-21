import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea, QueryLink } from "@/components/pending-nav";
import { Button } from "@/components/ui/button";
import { StatusPill, type StatusTone } from "@/components/ui/status-pill";
import { BeltChip } from "@/features/belts/belt";
import { StudentFilters, type ListFilter } from "@/features/students/components/student-filters";
import { listStudentsWithPackages, type PackageState, type StudentListItem } from "@/features/students/list-queries";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { packageLabel } from "@/lib/class-label";
import { cn, formatThaiDate, todayInBangkok } from "@/lib/utils";

const PER_PAGE = 30;
const TONE: Record<PackageState, StatusTone> = { active: "ok", soon: "warn", expired: "danger", none: "neutral" };
const COLS = "md:grid md:grid-cols-[84px_minmax(0,1fr)_140px_190px_90px_120px_120px_20px] md:items-center md:gap-4";

type SP = { q?: string; f?: string; belt?: string; status?: string; page?: string };

/** D2 · รายชื่อนักเรียน: search, filter chips with counts, belt/status selects, table with package state, 30 per page. */
export default async function StudentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRole(...STAFF_ROLES);
  const sp = await searchParams;
  const q = sp.q ?? "";
  const filter: ListFilter = sp.f === "soon" || sp.f === "expired" ? sp.f : "all";
  const belt = sp.belt && /^\d+$/.test(sp.belt) ? sp.belt : "all";
  const status = sp.status === "active" || sp.status === "inactive" ? sp.status : "all";
  const today = todayInBangkok();
  const [t, tc, all] = await Promise.all([getTranslations("students"), getTranslations(), listStudentsWithPackages(q, today)]);

  // Chip counts follow the search, belt and status choices; the chip itself narrows the rows.
  const base = all.filter((s) => (belt === "all" || String(s.beltRankId) === belt) && (status === "all" || s.status === status));
  const counts: Record<ListFilter, number> = {
    all: base.length,
    soon: base.filter((s) => s.pkgState === "soon").length,
    expired: base.filter((s) => s.pkgState === "expired").length,
  };
  const rows = filter === "all" ? base : base.filter((s) => s.pkgState === filter);
  const belts = [...new Map(all.filter((s) => s.belt).map((s) => [s.beltRankId, s.belt as string])).entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([id, name]) => ({ id, name }));

  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (filter !== "all") params.set("f", filter);
    if (belt !== "all") params.set("belt", belt);
    if (status !== "all") params.set("status", status);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `/staff/students?${qs}` : "/staff/students";
  };
  const pkgName = (s: StudentListItem) =>
    s.pkg ? packageLabel(tc, { class_types: s.pkg.classTypes, sessions: s.pkg.sessions, days: s.pkg.days }) : "—";

  return (
    <>
      <PageHeader
        title={t("list.title")}
        description={t("list.description")}
        actions={
          <Button asChild variant="outline" size="lg">
            <Link href="/staff/students/new">{t("list.addOld")}</Link>
          </Button>
        }
      />
      <StudentFilters
        key={`${q}|${filter}|${belt}|${status}`}
        q={q}
        filter={filter}
        belt={belt}
        status={status}
        counts={counts}
        belts={belts}
        total={rows.length}
      />

      <PendingArea fallback={<PageSkeleton kind="panel" />}>
        {rows.length === 0 ? (
          <EmptyState title={t("list.empty")} />
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border bg-card">
              <div aria-hidden className={cn("hidden bg-muted px-5 py-2.5 text-meta font-semibold text-muted-foreground", COLS)}>
                <span>{t("fields.code")}</span>
                <span>{t("registrations.student")}</span>
                <span>{t("list.belt")}</span>
                <span>{t("list.package")}</span>
                <span className="text-right">{t("list.left")}</span>
                <span>{t("list.expires")}</span>
                <span>{t("list.status")}</span>
                <span />
              </div>
              <ul>
                {shown.map((s) => {
                  const memberExpired = s.membershipExpiresOn != null && s.membershipExpiresOn < today;
                  return (
                    <li key={s.id} className="border-t first:border-t-0 md:first:border-t">
                      <Link
                        href={`/staff/students/${s.id}`}
                        aria-label={t("list.open", { name: s.name })}
                        className={cn(
                          "flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-3.5 transition-colors outline-none hover:bg-muted focus-visible:bg-muted",
                          COLS,
                        )}
                      >
                        <span className="order-2 text-label text-muted-foreground tabular-nums md:order-none">{s.code}</span>
                        <span className="order-1 grid w-full min-w-0 md:order-none md:w-auto">
                          <span className="truncate text-label font-medium">{s.name}</span>
                          {s.nickname ? <span className="truncate text-meta text-muted-foreground">{s.nickname}</span> : null}
                        </span>
                        <span className="order-3 md:order-none">{s.belt ? <BeltChip rankId={s.beltRankId} name={s.belt} /> : "–"}</span>
                        <span className="order-4 hidden text-label text-muted-foreground md:order-none md:block">{pkgName(s)}</span>
                        <span className="order-5 text-label font-medium tabular-nums md:order-none md:text-right">
                          {!s.pkg ? "—" : s.pkg.remaining == null ? t("list.unlimited") : s.pkg.remaining}
                        </span>
                        <span className="order-6 hidden text-label text-muted-foreground md:order-none md:grid">
                          {s.pkg?.expiresOn ? formatThaiDate(s.pkg.expiresOn) : "—"}
                          {memberExpired ? <span className="text-help font-semibold text-primary">{t("list.memberExpired")}</span> : null}
                        </span>
                        <span className="order-7 flex flex-wrap gap-1.5 md:order-none">
                          <StatusPill tone={TONE[s.pkgState]}>{t(`list.pkg.${s.pkgState}`)}</StatusPill>
                          {s.status === "inactive" ? <StatusPill tone="neutral">{t("detail.statuses.inactive")}</StatusPill> : null}
                          {memberExpired ? <StatusPill tone="danger" className="md:hidden">{t("list.memberExpired")}</StatusPill> : null}
                        </span>
                        <ChevronRight className="order-8 ml-auto size-[18px] text-muted-foreground md:order-none md:ml-0" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 text-meta text-muted-foreground">
                {t("list.paging", {
                  from: (page - 1) * PER_PAGE + 1,
                  to: Math.min(page * PER_PAGE, rows.length),
                  total: rows.length,
                  per: PER_PAGE,
                })}
              </p>
              {page > 1 ? (
                <Button asChild variant="outline" className="min-h-11 sm:min-h-10">
                  <QueryLink href={pageHref(page - 1)}>{t("list.prev")}</QueryLink>
                </Button>
              ) : (
                <Button variant="outline" disabled className="min-h-11 sm:min-h-10">
                  {t("list.prev")}
                </Button>
              )}
              {page < pages ? (
                <Button asChild variant="outline" className="min-h-11 sm:min-h-10">
                  <QueryLink href={pageHref(page + 1)}>{t("list.next")}</QueryLink>
                </Button>
              ) : (
                <Button variant="outline" disabled className="min-h-11 sm:min-h-10">
                  {t("list.next")}
                </Button>
              )}
            </div>
          </>
        )}
      </PendingArea>
    </>
  );
}
