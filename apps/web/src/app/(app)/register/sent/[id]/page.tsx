import Link from "next/link";
import { FileX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";
import { FocusHeader } from "@/components/focus-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { formatThaiDateTimeText } from "@/lib/utils";
import { HideAppChrome, OkRing } from "@/features/portal/components/screen-parts";
import { listMyRegistrations } from "@/features/register/queries";
import { requireRole } from "@/lib/auth";

/** M6b · ส่งใบสมัครแล้ว (Figma 219:918): full screen after "ส่งใบสมัคร", read back from this account's applications. */
export default async function RegistrationSentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ old?: string }>;
}) {
  const me = await requireRole();
  const [{ id }, { old }, t] = await Promise.all([params, searchParams, getTranslations("register")]);
  const r = (await listMyRegistrations(me.id)).find((x) => x.id === id);
  const home = me.role === "customer" ? "/portal" : "/";

  if (!r) {
    return (
      <>
        <FocusHeader title={t("title")} backHref="/register" />
        <EmptyState icon={FileX} title={t("sent.notFound")} description={t("sent.notFoundHint")} />
      </>
    );
  }

  const date = formatThaiDateTimeText(r.createdAt);
  return (
    <div className="flex flex-1 flex-col items-center gap-5 pt-14 pb-2">
      <HideAppChrome />
      <OkRing />
      <h1 className="text-center text-title leading-[1.35]">{t("sent.title")}</h1>
      <p className="text-center text-label text-muted-foreground">{t(old ? "sent.bodyOld" : "sent.body")}</p>
      <Card className="w-full gap-2 rounded-2xl p-5">
        <p className="flex items-center gap-2">
          <span className="min-w-0 flex-1 text-label font-semibold">{r.studentName || "—"}</span>
          <StatusPill
            tone={r.status === "pending" ? "warn" : r.status === "trial_booked" ? "gold" : r.status === "rejected" ? "danger" : "ok"}
          >
            {t(`status.${r.status}`)}
          </StatusPill>
        </p>
        <p className="text-meta text-muted-foreground">
          {r.branchName ? t("sent.meta", { branch: r.branchName, date }) : t("sent.metaNoBranch", { date })}
        </p>
      </Card>
      <div className="min-h-6 flex-1" />
      <Button asChild size="lg" className="w-full">
        <Link href={home}>{t("sent.toPortal")}</Link>
      </Button>
    </div>
  );
}
