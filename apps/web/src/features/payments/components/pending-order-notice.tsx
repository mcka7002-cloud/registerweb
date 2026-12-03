import Link from "next/link";
import { useTranslations } from "next-intl";
import { CircleAlert, Clock } from "lucide-react";
import { formatThaiDateTime } from "@/features/portal/format";
import { cn, formatBaht } from "@/lib/utils";
import { splitRejectReason } from "../reject-reason";

/**
 * Slip notice under the student card. Pending (M2 "Pending notice"): warn-soft box, clock, "รอครูตรวจสลิป ยอด X บาท"
 * and a link to the sent slip. Rejected (M2b): primary-soft box with a red border, the teacher's reason and
 * "ส่งสลิปใหม่". Works in server and client components; `createdAt` is an ISO timestamp.
 */
export function OrderNotice({
  status,
  total,
  createdAt,
  reason,
  href,
  className,
}: {
  status: "pending_review" | "rejected";
  total: number;
  createdAt: string;
  reason?: string | null;
  /** Purchase page of the student: shows the sent slip while pending, starts a new purchase after a rejection. */
  href: string;
  className?: string;
}) {
  const t = useTranslations("portal.order");
  const amount = formatBaht(Number(total));
  const date = formatThaiDateTime(createdAt);
  const link = "mt-0.5 inline-flex min-h-11 w-fit items-center text-label font-semibold text-primary underline-offset-4 hover:underline -my-2.5";

  if (status === "rejected") {
    const { title, detail } = splitRejectReason(reason ?? "");
    return (
      <div role="status" className={cn("flex items-start gap-3 rounded-2xl border border-primary bg-primary-soft p-4", className)}>
        <CircleAlert className="size-[22px] shrink-0 text-primary" aria-hidden />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className="text-label font-semibold text-primary">
            {title ? t("rejectedTitle", { reason: title }) : t("rejectedTitleNoReason")}
          </p>
          <p className="text-meta text-foreground">{detail || t("rejectedBody", { total: amount, date })}</p>
          <Link href={href} className={link}>
            {t("resend")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div role="status" className={cn("flex items-start gap-3 rounded-2xl bg-warning p-4", className)}>
      <Clock className="size-[22px] shrink-0 text-warning-foreground" aria-hidden />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="text-label font-semibold text-warning-foreground">{t("pendingTitle", { total: amount })}</p>
        <p className="text-meta text-muted-foreground">{t("pendingBody", { date })}</p>
        <Link href={href} className={link}>
          {t("viewSlip")}
        </Link>
      </div>
    </div>
  );
}
