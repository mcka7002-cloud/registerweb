"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ErrorBox } from "@/features/portal/components/screen-parts";
import { errorKey } from "@/lib/utils";
import { openClaim, type Claim } from "../actions";
import { QrPanel } from "./qr-panel";

/** "เปิด QR ให้ผู้ปกครอง" on the student page: opens the student's QR (the same one again while it is unused). */
export function OpenQrDialog({
  studentId,
  studentName,
  branch,
  knownAccounts,
}: {
  studentId: string;
  studentName: string;
  branch: { id: string; name: string };
  knownAccounts: string[];
}) {
  const t = useTranslations("claim.qr");
  const tRoot = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [claim, setClaim] = useState<Claim | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function load() {
    setError(null);
    startTransition(async () => {
      const res = await openClaim(studentId);
      if (res.ok) setClaim(res.data);
      else setError(res.code);
    });
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setClaim(null);
      load();
    } else {
      // Not while it is open: with the second account linked this button, and the dialog with it, leaves the page.
      router.refresh();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-11">
          <QrCode aria-hidden />
          {t("open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="leading-snug">{t("title")}</DialogTitle>
          <DialogDescription>{studentName}</DialogDescription>
        </DialogHeader>
        {claim ? (
          <QrPanel
            studentId={studentId}
            studentName={studentName}
            branch={branch}
            claim={claim}
            knownAccounts={knownAccounts}
            narrow
            actions={
              <Button type="button" variant="secondary" size="lg" onClick={() => onOpenChange(false)}>
                {tRoot("actions.close")}
              </Button>
            }
          />
        ) : error ? (
          <div className="grid gap-4">
            <ErrorBox title={tRoot(errorKey(error))} />
            <Button type="button" variant="outline" size="lg" onClick={load} disabled={pending}>
              {t("retry")}
            </Button>
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-label text-muted-foreground">
            {tRoot("status.loading")}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
