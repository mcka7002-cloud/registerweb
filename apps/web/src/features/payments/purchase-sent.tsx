import Link from "next/link";
import { Clock } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { FocusHeader } from "@/components/focus-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { formatThaiDateTime } from "@/features/portal/format";
import { HideAppChrome, OkRing } from "@/features/portal/components/screen-parts";
import { formatBaht } from "@/lib/utils";
import type { PurchaseOptions } from "./queries";

/**
 * M5b · ส่งสลิปแล้ว (Figma 213:688) right after sending (`?sent=1`, full screen), and the same summary with a back
 * header when the parent opens the purchase page while that slip still waits for a teacher.
 */
export async function PurchaseSent({
  options,
  sent,
  slipUrl,
  backHref,
}: {
  options: PurchaseOptions & { pending_order: NonNullable<PurchaseOptions["pending_order"]> };
  sent: boolean;
  slipUrl: string | null;
  backHref: string;
}) {
  const [t, tp] = await Promise.all([getTranslations("payments.buy"), getTranslations("package")]);
  const order = options.pending_order;
  // Item descriptions are template names from the database; show the package label instead when it matches.
  const describe = (description: string) => {
    const tpl = options.templates.find((x) => x.name === description);
    if (!tpl) return description;
    return tpl.sessions == null
      ? tp("labelUnlimited", { days: tpl.duration_days })
      : tp("label", { sessions: tpl.sessions, days: tpl.duration_days });
  };
  const what = [...order.items.map((i) => describe(i.description)), options.student.name].join(" · ");
  // With the back header the page title is the header's h1.
  const Title = sent ? "h1" : "h2";

  return (
    <>
      {sent ? <HideAppChrome /> : <FocusHeader title={t("title")} backHref={backHref} />}
      <div className={sent ? "flex flex-1 flex-col items-center gap-5 pt-10 pb-2" : "flex flex-1 flex-col items-center gap-5 pt-4 pb-2"}>
        {sent ? (
          <OkRing />
        ) : (
          <div className="flex size-24 shrink-0 items-center justify-center rounded-full bg-warning text-warning-foreground">
            <Clock className="size-12" strokeWidth={1.25} aria-hidden />
          </div>
        )}
        <Title className="text-center text-title leading-[1.35]">{sent ? t("sentTitle") : t("pendingTitle")}</Title>
        <p className="text-center text-label text-muted-foreground">{sent ? t("sentBody") : t("pendingBody")}</p>
        <Card className="w-full gap-2.5 rounded-2xl p-5">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-label font-semibold">{t("sentLabel")}</span>
            <StatusPill tone="warn">{t("waitingReview")}</StatusPill>
          </p>
          <p className="text-label text-muted-foreground">{what}</p>
          <p className="font-heading text-[1.5rem] leading-[1.35] font-medium tabular-nums">
            {t("amount", { amount: formatBaht(order.total) })}
          </p>
          <p className="text-meta text-muted-foreground">
            {t("sentAt", { date: formatThaiDateTime(order.created_at) })}
            {order.method ? ` · ${t("method")} ${t(`methods.${order.method}`)}` : ""}
          </p>
        </Card>
        <div className="min-h-6 flex-1" />
        <Button asChild size="lg" className="w-full">
          <Link href={backHref}>{t("toPortal")}</Link>
        </Button>
        {slipUrl ? (
          <Button asChild size="lg" variant="secondary" className="w-full">
            <a href={slipUrl} target="_blank" rel="noopener">
              {t("viewSlip")}
            </a>
          </Button>
        ) : null}
      </div>
    </>
  );
}
