"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn, errorKey } from "@/lib/utils";
import { reviewVoid } from "../actions";
import { ReasonField } from "./reason-field";

const DIALOG = "gap-[18px] p-8 sm:max-w-[600px]";
const TITLE = "text-2xl leading-[1.35]";

/**
 * Approve / reject one void request in "คิวตรวจ" and on the receipt. PACKAGE_IN_USE stays visible inside the approve dialog.
 * Whoever asked cannot approve (the database refuses it too): they see why, and can take the request back.
 */
export function VoidReviewActions({
  documentId,
  docNo,
  ownRequest,
  size = "sm",
}: {
  documentId: string;
  docNo: string;
  /** The signed-in admin asked for this cancellation. */
  ownRequest: boolean;
  /** "lg" in the receipt page header (Figma D6c), "sm" in the คิวตรวจ table. */
  size?: "sm" | "lg";
}) {
  const t = useTranslations("control.queue");
  const tRoot = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [mode, setMode] = useState<"approve" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  function openChange(next: "approve" | "reject" | null) {
    setMode(next);
    setReason("");
    setError(null);
  }

  function submit(approve: boolean) {
    startTransition(async () => {
      const res = await reviewVoid({ document_id: documentId, approve, reason });
      if (!res.ok) {
        setError(res.code);
        toast.error(tRoot(errorKey(res.code)));
        return;
      }
      toast.success(t(approve ? "approved" : ownRequest ? "withdrawn" : "rejected", { docNo }));
      openChange(null);
      router.refresh();
    });
  }

  const errorBox = error ? (
    <div role="alert" className="flex gap-2.5 rounded-md bg-primary-soft p-3.5 text-meta text-foreground">
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
      <div>
        <p className="font-semibold text-primary">{tRoot(errorKey(error))}</p>
        {error === "PACKAGE_IN_USE" ? <p className="mt-1">{t("inUseHint")}</p> : null}
      </div>
    </div>
  ) : null;

  return (
    <div className={cn("flex flex-wrap items-center justify-end", size === "lg" ? "gap-3" : "gap-2")}>
      {/* the receipt page says it in the header and the request card */}
      {ownRequest && size === "sm" ? (
        <p className="max-w-44 min-w-28 text-right text-meta whitespace-normal text-muted-foreground">{t("needsOtherAdmin")}</p>
      ) : null}
      <Dialog open={mode === "reject"} onOpenChange={(o) => openChange(o ? "reject" : null)}>
        <DialogTrigger asChild>
          <Button variant="outline" size={size} disabled={pending}>
            {t(ownRequest ? "withdraw" : "reject")}
          </Button>
        </DialogTrigger>
        <DialogContent className={DIALOG}>
          <DialogHeader className="gap-[18px]">
            <DialogTitle className={TITLE}>{t(ownRequest ? "withdrawTitle" : "rejectTitle", { docNo })}</DialogTitle>
            <DialogDescription className="text-label">{t(ownRequest ? "withdrawHint" : "rejectHint")}</DialogDescription>
          </DialogHeader>
          <ReasonField
            id={`reject-${documentId}`}
            label={t("reason")}
            value={reason}
            onChange={setReason}
            placeholder={t(ownRequest ? "withdrawPlaceholder" : "rejectPlaceholder")}
          />
          {errorBox}
          <DialogFooter>
            <Button variant="secondary" size="lg" onClick={() => openChange(null)}>
              {tRoot("actions.close")}
            </Button>
            <Button size="lg" disabled={pending || reason.trim() === ""} onClick={() => submit(false)}>
              {t(ownRequest ? "withdraw" : "rejectConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {ownRequest ? null : (
        <Dialog open={mode === "approve"} onOpenChange={(o) => openChange(o ? "approve" : null)}>
          <DialogTrigger asChild>
            <Button variant="danger" size={size} disabled={pending}>
              {t("approve")}
            </Button>
          </DialogTrigger>
          <DialogContent className={DIALOG}>
            <DialogHeader className="gap-[18px]">
              <DialogTitle className={TITLE}>{t("approveTitle", { docNo })}</DialogTitle>
              <DialogDescription className="text-label">{t("approveHint")}</DialogDescription>
            </DialogHeader>
            <ReasonField id={`approve-${documentId}`} label={t("approveNote")} value={reason} onChange={setReason} />
            {errorBox}
            <DialogFooter>
              <Button variant="secondary" size="lg" onClick={() => openChange(null)}>
                {tRoot("actions.close")}
              </Button>
              <Button variant="destructive" size="lg" disabled={pending} onClick={() => submit(true)}>
                {t("approveConfirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
