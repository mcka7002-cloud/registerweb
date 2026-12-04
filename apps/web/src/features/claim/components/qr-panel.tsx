"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CircleAlert, CircleCheck, Link2, MonitorSmartphone, TabletSmartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/features/admin/use-run-action";
import { createBrowserClient } from "@/lib/supabase/client";
import { cn, formatThaiDate, todayInBangkok } from "@/lib/utils";
import { hideClaim, openClaim, type Claim } from "../actions";
import { usePoll } from "../use-poll";
import { ClaimQr, claimUrl } from "./claim-qr";

const POLL_MS = 5000;
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/**
 * The QR a parent scans (D10b): after adding an old student, and in a dialog on the student page. While it is open it asks every
 * few seconds whether someone has scanned it, and whether the iPad of the branch still shows it (it stops after 10 minutes,
 * when it is closed there, or when another teacher opens a QR).
 */
export function QrPanel({
  studentId,
  studentName,
  branch,
  claim: first,
  knownAccounts,
  narrow = false,
  actions,
}: {
  studentId: string;
  studentName: string;
  branch: { id: string; name: string };
  claim: Claim;
  /** Accounts linked before the QR was opened: any other one has just scanned it. */
  knownAccounts: string[];
  /** In a dialog: the QR above the text at every width. */
  narrow?: boolean;
  /** Buttons after "เอาออกจาก iPad". */
  actions?: React.ReactNode;
}) {
  const t = useTranslations("claim.qr");
  const { pending, run } = useRunAction();
  const [claim, setClaim] = useState(first);
  const [onKiosk, setOnKiosk] = useState(true);
  const [linked, setLinked] = useState<{ name: string; email: string } | null>(null);
  /** Counts the button presses, so an answer that was asked for before one does not undo it. */
  const presses = useRef(0);

  usePoll(
    async (signal) => {
      const supabase = createBrowserClient();
      const before = presses.current;
      const [accounts, kiosk] = await Promise.all([
        supabase.from("student_accounts").select("account_id, profiles(full_name, email)").eq("student_id", studentId).abortSignal(signal),
        supabase.rpc("kiosk_claim", { p_branch: branch.id }).abortSignal(signal),
      ]);
      const scanned = accounts.data?.find((a) => !knownAccounts.includes(a.account_id));
      if (scanned) {
        const p = one(scanned.profiles);
        setLinked({ name: p?.full_name ?? "", email: p?.email ?? "" });
        return;
      }
      if (!kiosk.error && presses.current === before) {
        setOnKiosk((kiosk.data as { student_id?: string } | null)?.student_id === studentId);
      }
    },
    POLL_MS,
    linked === null,
  );

  function toggleKiosk() {
    presses.current++;
    if (onKiosk) {
      run(
        () => hideClaim(studentId),
        () => {
          presses.current++;
          setOnKiosk(false);
        },
      );
      return;
    }
    run(
      () => openClaim(studentId),
      (next) => {
        presses.current++;
        setClaim(next);
        setOnKiosk(true);
      },
    );
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(claimUrl(claim.token));
      toast.success(t("copied"));
    } catch (err) {
      console.error("[QrPanel] copy failed", err);
      toast.error(t("copyFailed"));
    }
  }

  if (linked) {
    return (
      <div className="grid gap-5">
        <div role="status" className="flex items-start gap-3 rounded-md bg-success p-4">
          <CircleCheck className="mt-0.5 size-6 shrink-0 text-success-foreground" aria-hidden />
          <div className="grid min-w-0 gap-0.5">
            <p className="text-body font-semibold text-success-foreground">{t("linked", { name: studentName })}</p>
            <p className="text-label break-words">{[linked.name, linked.email].filter(Boolean).join(" · ")}</p>
            <p className="text-meta text-muted-foreground">{t("linkedHint")}</p>
          </div>
        </div>
        {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
      </div>
    );
  }

  const KioskIcon = onKiosk ? CircleAlert : MonitorSmartphone;
  return (
    <div className={cn("flex flex-col gap-5", !narrow && "lg:flex-row lg:items-start lg:gap-8")}>
      <div className={cn("grid shrink-0 justify-items-center gap-1 self-center", !narrow && "lg:self-start")}>
        <ClaimQr token={claim.token} alt={t("alt", { name: studentName })} className="w-[220px] p-6" />
        <Button type="button" variant="ghost" className="min-h-11 text-muted-foreground" onClick={copyLink}>
          <Link2 aria-hidden />
          {t("copy")}
        </Button>
      </div>

      <div className="grid min-w-0 flex-1 gap-3.5">
        <p
          role="status"
          className={cn("flex items-start gap-2.5 rounded-md px-3.5 py-3 text-meta", onKiosk ? "bg-warning" : "bg-muted")}
        >
          <KioskIcon
            className={cn("mt-px size-5 shrink-0", onKiosk ? "text-warning-foreground" : "text-muted-foreground")}
            aria-hidden
          />
          {onKiosk ? t("onKiosk", { branch: branch.name }) : t("notOnKiosk")}
        </p>
        <p className="text-meta text-muted-foreground">
          {t("once", { date: formatThaiDate(todayInBangkok(new Date(claim.expires_at))) })}
        </p>
        <p className="text-meta text-muted-foreground">{t("later")}</p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" size="lg" onClick={toggleKiosk} disabled={pending}>
            <TabletSmartphone aria-hidden />
            {onKiosk ? t("hide") : t("show")}
          </Button>
          {actions}
        </div>
      </div>
    </div>
  );
}
