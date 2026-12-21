import Link from "next/link";
import { ArrowLeftRight, CalendarClock, UserPlus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { BrandLogo, Mascot } from "@/components/brand";
import { PageSkeleton } from "@/components/page-skeleton";
import { PendingArea, QueryLink } from "@/components/pending-nav";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { ClaimWatcher } from "@/features/checkin/components/claim-panel";
import { Scanner } from "@/features/checkin/components/scanner";
import { bangkokTimeOfDay, hhmm, pickCurrentSession } from "@/features/checkin/kiosk";
import { getSessionBoard, listKioskBranches, listSessions } from "@/features/checkin/queries";
import { readList } from "@/features/kiosk-students/list";
import { requireRole } from "@/lib/auth";
import { sessionKind } from "@/lib/class-label";
import { callRpc } from "@/lib/rpc";
import { formatThaiDate, todayInBangkok } from "@/lib/utils";

/** Branch and class pickers: reached from the quiet "เปลี่ยนคลาส / เปลี่ยนสาขา" links on the scan screen. */
function KioskFrame({
  title,
  subtitle,
  logoAlt,
  children,
}: {
  title: string;
  subtitle?: string;
  logoAlt: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between gap-4 border-b border-border bg-card px-8 py-4">
        <BrandLogo alt={logoAlt} priority className="h-12" />
        {subtitle ? <p className="text-label text-muted-foreground">{subtitle}</p> : null}
        <SignOutButton />
      </header>
      <main className="flex flex-1 flex-col gap-8 px-8 py-10 md:px-14">
        <div className="flex items-center gap-5">
          <Mascot className="h-24" />
          <h1 className="text-4xl leading-[1.35]">{title}</h1>
        </div>
        {children}
      </main>
    </div>
  );
}

const QUIET_LINK =
  "inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-label font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none [&_svg]:size-[18px]";

async function KioskPageContent({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; session?: string; pick?: string }>;
}) {
  const me = await requireRole("kiosk", "admin", "teacher");
  const [t, tc] = await Promise.all([getTranslations("checkin"), getTranslations()]);
  const logoAlt = (await getTranslations("app"))("logoAlt");
  const { branch: branchParam, session: sessionParam, pick } = await searchParams;

  const branches = await listKioskBranches(me);
  const today = todayInBangkok();
  const todayLabel = t("today", {
    date: formatThaiDate(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  });

  if (branches.length === 0) {
    return (
      <KioskFrame title={t("title")} logoAlt={logoAlt}>
        <p className="text-2xl text-muted-foreground">{t("noBranches")}</p>
      </KioskFrame>
    );
  }

  const branch = branches.find((b) => b.id === branchParam) ?? (branches.length === 1 ? branches[0] : null);

  if (!branch) {
    return (
      <KioskFrame title={t("chooseBranch")} subtitle={todayLabel} logoAlt={logoAlt}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {branches.map((b) => (
            <Button key={b.id} asChild variant="outline" className="h-28 rounded-xl font-heading text-3xl font-medium">
              <QueryLink href={`/kiosk?branch=${b.id}`}>{b.name}</QueryLink>
            </Button>
          ))}
        </div>
      </KioskFrame>
    );
  }

  const branchHref = `/kiosk?branch=${branch.id}`;
  // "เพิ่มนักเรียนเดิม": hidden only when the branch switched it off and nothing is left to show.
  const oldRes = await callRpc("kiosk_students", { p_branch: branch.id });
  const oldList = oldRes.ok ? readList(oldRes.data) : null;
  const showOld = !!oldList && (oldList.enabled || oldList.items.length > 0);
  const sessions = await listSessions(branch.id, today);
  const current = pickCurrentSession(sessions, bangkokTimeOfDay());
  const session = pick ? null : (sessions.find((s) => s.id === sessionParam) ?? current);
  const timeOf = (s: { startsAt: string; endsAt: string }) => t("time", { start: hhmm(s.startsAt), end: hhmm(s.endsAt) });

  if (!session) {
    return (
      <KioskFrame title={`${t("chooseSession")} · ${branch.name}`} subtitle={todayLabel} logoAlt={logoAlt}>
        {sessions.length === 0 ? (
          <>
            <p className="text-2xl text-muted-foreground">{t("noSessions")}</p>
            <ClaimWatcher branchId={branch.id} />
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sessions.map((s) => (
              <Button
                key={s.id}
                asChild
                variant="outline"
                className="h-auto min-h-28 flex-col gap-1 rounded-xl py-4 font-heading text-4xl font-medium"
              >
                {/* The current class goes back to the automatic choice, so the kiosk keeps following the day. */}
                <QueryLink href={s.id === current?.id ? branchHref : `${branchHref}&session=${s.id}`}>
                  {timeOf(s)}
                  <span className="font-sans text-xl text-muted-foreground">{sessionKind(tc, s)}</span>
                  {s.id === current?.id ? (
                    <StatusPill tone="gold" className="font-sans">
                      {t("panel.currentClass")}
                    </StatusPill>
                  ) : null}
                </QueryLink>
              </Button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          {showOld ? (
            <Button asChild variant="outline" size="lg">
              <Link href={`/kiosk/students?branch=${branch.id}`}>{tc("kioskStudents.link")}</Link>
            </Button>
          ) : null}
          {sessions.length > 0 ? (
            <Button asChild variant="outline" size="lg">
              <QueryLink href={branchHref}>{t("backToScan")}</QueryLink>
            </Button>
          ) : null}
          {branches.length > 1 ? (
            <Button asChild variant="outline" size="lg">
              <QueryLink href="/kiosk">{t("changeBranch")}</QueryLink>
            </Button>
          ) : null}
        </div>
      </KioskFrame>
    );
  }

  // bookings, attendances, students and class_session_teachers are staff-only under RLS: the kiosk role reads none.
  const board = me.role === "kiosk" ? null : await getSessionBoard(session.id);
  const isOtherClass = current !== null && session.id !== current.id;

  return (
    <Scanner
      key={session.id}
      branchId={branch.id}
      branchName={`${sessionKind(tc, session)} · ${branch.name}`}
      sessionId={session.id}
      timeLabel={timeOf(session)}
      currentTimeLabel={current ? hhmm(current.startsAt) : null}
      isOtherClass={isOtherClass}
      dateLabel={formatThaiDate(today, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
      board={board}
      currentHref={branchHref}
      footer={
        <>
          <QueryLink href={`${branchHref}&pick=1`} className={QUIET_LINK}>
            <CalendarClock aria-hidden />
            {t("changeSession")}
          </QueryLink>
          {showOld ? (
            <Link href={`/kiosk/students?branch=${branch.id}`} className={QUIET_LINK}>
              <UserPlus aria-hidden />
              {tc("kioskStudents.link")}
            </Link>
          ) : null}
          {branches.length > 1 ? (
            <QueryLink href="/kiosk" className={QUIET_LINK}>
              <ArrowLeftRight aria-hidden />
              {t("changeBranch")}
            </QueryLink>
          ) : null}
          <SignOutButton variant="icon" className="ml-auto" />
        </>
      }
    />
  );
}

export default function KioskPage(props: React.ComponentProps<typeof KioskPageContent>) {
  return (
    <PendingArea fallback={<PageSkeleton kind="kiosk" />}>
      <KioskPageContent {...props} />
    </PendingArea>
  );
}
