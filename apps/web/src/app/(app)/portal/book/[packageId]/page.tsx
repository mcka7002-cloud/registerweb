import Link from "next/link";
import { CalendarX, PackageX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { EmptyState } from "@/components/empty-state";
import { FocusHeader } from "@/components/focus-header";
import { Button } from "@/components/ui/button";
import { BookClassesForm } from "@/features/booking/components/book-classes-form";
import { WarnBox } from "@/features/booking/components/portal-parts";
import { getPackageForBooking, type BookableSessions } from "@/features/booking/queries";
import { ChildRow } from "@/features/payments/purchase-ui";
import { ErrorBox } from "@/features/portal/components/screen-parts";
import { requireRole } from "@/lib/auth";
import { packageLabel } from "@/lib/class-label";
import { callRpc } from "@/lib/rpc";
import { errorKey, formatThaiDate } from "@/lib/utils";

/**
 * M9c · เลือกคลาสวิ่งเช้า (Figma 344:2324): a package booked one class at a time (morning run, unlimited; answers 88 and 141).
 * The list, the counts and the last day come from `bookable_sessions`; booking goes through `portal_book_session`.
 * Parents cannot cancel (answer 142), so there is no cancel button.
 */
export default async function BookClassesPage({ params }: { params: Promise<{ packageId: string }> }) {
  await requireRole("customer");
  const [{ packageId }, t, tp, tc] = await Promise.all([
    params,
    getTranslations("booking.single"),
    getTranslations("booking.pick"),
    getTranslations(),
  ]);
  const pkg = z.guid().safeParse(packageId).success ? await getPackageForBooking(packageId) : null;

  if (!pkg) {
    return (
      <>
        <FocusHeader title={t("title")} backHref="/portal" />
        <EmptyState icon={PackageX} title={tp("notFound")} description={tp("notFoundHint")} />
      </>
    );
  }

  const run = pkg.class_types.includes("run");
  const title = run ? t("titleRun") : t("title");
  const home = `/portal?s=${pkg.student.id}`;
  const back = (
    <Button asChild variant="outline" size="lg">
      <Link href={home}>{tp("back")}</Link>
    </Button>
  );
  const label = packageLabel(tc, { class_types: pkg.class_types, sessions: pkg.sessions_total, days: pkg.duration_days });
  const res = await callRpc<BookableSessions>("bookable_sessions", { p_package: pkg.id });
  const notes = (
    <>
      {res.ok && res.data.last_day ? (
        <p className="text-meta text-muted-foreground">
          {t(run ? "untilRun" : "until", { date: formatThaiDate(res.data.last_day), days: pkg.duration_days })}
        </p>
      ) : null}
      <WarnBox>{t("noCancel")}</WarnBox>
    </>
  );

  return (
    <>
      <FocusHeader title={title} backHref={home} />
      <div className="flex flex-1 flex-col gap-5">
        <ChildRow name={pkg.student.full_name} line={pkg.branch_name ? t("line", { package: label, branch: pkg.branch_name }) : label} />
        {!res.ok ? (
          <>
            <ErrorBox title={title} body={tc(errorKey(res.code))} />
            {back}
          </>
        ) : (
          <>
            <section className="grid gap-2.5" aria-labelledby="book-title">
              <div className="grid gap-1.5">
                <h2 id="book-title" className="text-[1.25rem] leading-[1.35]">
                  {t("pickTitle")}
                </h2>
                <p className="text-meta text-muted-foreground">{run ? t("hintRun") : t("hint")}</p>
              </div>
              <p className="text-label font-semibold">
                {res.data.left === null
                  ? t("countsUnlimited", { booked: res.data.booked })
                  : t("counts", { left: Math.max(0, res.data.left), booked: res.data.booked })}
              </p>
            </section>
            {res.data.sessions.length === 0 ? (
              <>
                <EmptyState icon={CalendarX} title={t("empty")} description={t("emptyHint")} />
                {notes}
              </>
            ) : (
              <BookClassesForm packageId={pkg.id} data={res.data}>
                {notes}
              </BookClassesForm>
            )}
          </>
        )}
      </div>
    </>
  );
}
