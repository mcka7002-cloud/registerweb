import Link from "next/link";
import { Award, Calendar, ChevronRight, History, User } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { addDays, classesToExam } from "@registerweb/domain";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { BeltChip } from "@/features/belts/belt";
import { StudentPhoto } from "@/features/students/components/student-photo";
import { packageLabel as labelOf, sessionKind } from "@/lib/class-label";
import { cn, formatThaiDate, todayInBangkok } from "@/lib/utils";
import { formatClassDay, hhmm } from "../format";
import type { PortalPackage, PortalStudent } from "../queries";

/** Avatar 56: the student's photo, or the Figma placeholder (sunken circle, user glyph 26). */
export function StudentAvatar({ student, size = "lg" }: { student: Pick<PortalStudent, "photoPath" | "fullName">; size?: "lg" | "md" }) {
  const box = size === "lg" ? "size-14" : "size-10";
  if (student.photoPath) {
    return <StudentPhoto path={student.photoPath} alt={student.fullName} className={cn(box, "rounded-full border-0")} />;
  }
  return (
    <div className={cn(box, "flex shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground")}>
      <User className={size === "lg" ? "size-[26px]" : "size-5"} aria-hidden />
    </div>
  );
}

/** "แพ็กเกจเบสิค 8 ครั้ง / 30 วัน" (vocabulary table: never the bare "8 ครั้ง"). */
export async function packageLabel(p: Pick<PortalPackage, "sessionsTotal" | "durationDays" | "classTypes">): Promise<string> {
  return labelOf(await getTranslations(), { class_types: p.classTypes, sessions: p.sessionsTotal, days: p.durationDays });
}

/**
 * M2 "Student card": name, code · branch, belt; then ครั้งที่เหลือ first as a big Mitr number, expiry on the right,
 * a progress bar, the package line and the one red button "ซื้อแพ็กเกจ / ต่ออายุสมาชิก". The numbers are the package in
 * use; the others (another class type, or a renewal that waits) have a line of their own, because sessions do not add up.
 */
export async function StudentSummaryCard({ student: s }: { student: PortalStudent }) {
  const [t, tc] = await Promise.all([getTranslations("portal"), getTranslations()]);
  const today = todayInBangkok();
  const [current, ...others] = s.packages;
  const unlimited = current?.sessionsLeft === null;
  const left = current?.sessionsLeft ?? 0;
  const total = current?.sessionsTotal ?? 0;
  const expiresOn = current?.expiresOn ?? null;
  const otherLabels = await Promise.all(others.map((p) => packageLabel(p)));

  const exp = s.membershipExpiresOn;
  const membership = !exp ? (
    <span>{t("membership.none")}</span>
  ) : exp < today ? (
    <span className="font-medium text-primary">{t("membership.expired", { date: formatThaiDate(exp) })}</span>
  ) : exp <= addDays(today, 30) ? (
    <span className="font-medium text-warning-foreground">{t("membership.soon", { date: formatThaiDate(exp) })}</span>
  ) : (
    <span>{t("membership.until", { date: formatThaiDate(exp) })}</span>
  );

  return (
    <Card className="gap-4 p-5">
      <div className="flex items-center gap-3.5">
        <StudentAvatar student={s} />
        <div className="grid min-w-0 flex-1 justify-items-start gap-1">
          <h2 className="text-[1.25rem] leading-[1.35] text-foreground">{s.fullName}</h2>
          <p className="text-meta text-muted-foreground">
            {t("code", { code: s.code })}
            {s.branchName ? ` · ${s.branchName}` : ""}
          </p>
          {s.beltName ? (
            <BeltChip rankId={s.beltRankId} name={s.beltName} className="gap-1.5 py-1 pr-3 pl-1.5 text-help [&_svg]:h-5" />
          ) : null}
        </div>
      </div>

      <hr className="border-border" />

      <div className="flex items-end gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-meta text-muted-foreground">{t("sessions.label")}</p>
          {unlimited ? (
            <p className="font-heading text-title leading-[1.35] font-medium">{t("sessions.unlimited")}</p>
          ) : (
            <p className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="font-heading text-[3.5rem] leading-[1.1] font-medium text-foreground">{left}</span>
              <span className="text-body text-muted-foreground">
                {current ? t("sessions.of", { total }) : t("sessions.unit")}
              </span>
            </p>
          )}
        </div>
        {current ? (
          <div className="shrink-0">
            <p className="text-meta text-muted-foreground">{t("expiry.label")}</p>
            {expiresOn ? (
              <p className="text-[1.0625rem] font-semibold whitespace-nowrap">{formatThaiDate(expiresOn)}</p>
            ) : (
              <p className="max-w-36 text-meta font-medium">{t("expiry.notStarted")}</p>
            )}
          </div>
        ) : null}
      </div>

      {!unlimited && total > 0 ? (
        <div
          role="img"
          aria-label={t("sessions.progress", { left, total })}
          className="h-2 w-full overflow-hidden rounded-[4px] bg-muted"
        >
          <div className="h-2 rounded-[4px] bg-foreground" style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
        </div>
      ) : null}

      <p className="text-meta text-muted-foreground">
        {current ? (
          await packageLabel(current)
        ) : (
          t("sessions.none")
        )}
        {" · "}
        {membership}
      </p>

      {others.length > 0 ? (
        <ul className="grid gap-2 rounded-xl bg-muted px-4 py-3">
          {others.map((p, i) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta">
              <span className="font-medium">{otherLabels[i]}</span>
              <span className="text-muted-foreground">
                {p.sessionsLeft === null ? t("sessions.unlimited") : t("packages.left", { count: p.sessionsLeft })}
              </span>
              {p.waiting ? <StatusPill tone="warn">{tc("package.waiting")}</StatusPill> : null}
            </li>
          ))}
        </ul>
      ) : null}

      <Button asChild size="lg" className="w-full">
        <Link href={`/portal/buy/${s.id}`}>{t("buy")}</Link>
      </Button>
    </Card>
  );
}

/** M2 "Exam card": award glyph, "อีก N ครั้งถึงสอบเลื่อนสาย", one 16 × 8 gold dot per required class. */
export async function ExamCard({ done, required }: { done: number; required: number }) {
  const t = await getTranslations("portal.journey");
  const remaining = classesToExam(done, required);
  const filled = Math.min(done, required);
  return (
    <Card className="gap-3 p-5">
      <p className="flex items-center gap-3 text-body font-semibold">
        <Award className="size-[22px] shrink-0 text-gold-foreground" aria-hidden />
        {remaining > 0 ? t("left", { count: remaining }) : t("ready")}
      </p>
      <div className="flex gap-1" role="img" aria-label={t("attended", { done: filled, required })}>
        {Array.from({ length: required }, (_, i) => (
          <span key={i} className={cn("h-2 max-w-4 min-w-1 flex-1 rounded-[4px]", i < filled ? "bg-gold" : "bg-muted")} />
        ))}
      </div>
      <p className="text-meta text-muted-foreground">{t("attended", { done: filled, required })}</p>
    </Card>
  );
}

/** M2 "Classes card": booked classes with a "จองแล้ว" pill, then the link to history and receipts. */
export async function ClassesCard({ student: s }: { student: PortalStudent }) {
  const [t, tc] = await Promise.all([getTranslations("portal"), getTranslations()]);
  return (
    <Card className="gap-2 p-5">
      <h2 className="font-sans text-[1.0625rem] font-semibold">{t("bookings.title")}</h2>
      {s.bookings.length === 0 ? (
        <div className="grid gap-1 py-2">
          <p className="text-label">{t("bookings.empty")}</p>
          <p className="text-meta text-muted-foreground">{t("bookings.hint")}</p>
        </div>
      ) : (
        <ul className="flex flex-col">
          {s.bookings.map((b) => (
            <li key={b.id} className="flex items-center gap-3 border-b py-3 last:border-b-0">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <Calendar className="size-5" aria-hidden />
              </span>
              <span className="grid min-w-0 flex-1">
                <span className="text-label font-medium">{formatClassDay(b.classDate)}</span>
                <span className="text-meta text-muted-foreground">
                  {t("time", { start: hhmm(b.startsAt), end: hhmm(b.endsAt) })}
                  {" · "}
                  {sessionKind(tc, { class_type: b.classType, age_min: b.ageMin, age_max: b.ageMax })}
                  {s.branchName ? ` · ${s.branchName}` : ""}
                </span>
              </span>
              <StatusPill tone="ok">{t("bookings.booked")}</StatusPill>
            </li>
          ))}
        </ul>
      )}
      <Link
        href={`/portal/history/${s.id}`}
        className="-mx-2 flex min-h-11 items-center gap-2 rounded-md px-2 text-label font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <History className="size-[18px] shrink-0" aria-hidden />
        <span className="flex-1">{t("history.link")}</span>
        <ChevronRight className="size-[18px] shrink-0" aria-hidden />
      </Link>
    </Card>
  );
}
