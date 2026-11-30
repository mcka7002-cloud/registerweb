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
import { errorKey } from "@/lib/utils";
import { reviewVoid } from "../actions";
import { ReasonField } from "./reason-field";

const DIALOG = "gap-[18px] p-8 sm:max-w-[600px]";
const TITLE = "text-2xl leading-[1.35]";

/** Approve / reject one void request in "คิวตรวจ". PACKAGE_IN_USE stays visible inside the approve dialog. */
export function VoidReviewActions({
  documentId,
  docNo,
  size = "sm",
}: {
  documentId: string;
  docNo: string;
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
      toast.success(approve ? t("approved", { docNo }) : t("rejected", { docNo }));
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
    <div className={size === "lg" ? "flex flex-wrap justify-end gap-3" : "flex flex-wrap justify-end gap-2"}>
      <Dialog open={mode === "reject"} onOpenChange={(o) => openChange(o ? "reject" : null)}>
        <DialogTrigger asChild>
          <Button variant="outline" size={size} disabled={pending}>
            {t("reject")}
          </Button>
        </DialogTrigger>
        <DialogContent className={DIALOG}>
          <DialogHeader className="gap-[18px]">
            <DialogTitle className={TITLE}>{t("rejectTitle", { docNo })}</DialogTitle>
            <DialogDescription className="text-label">{t("rejectHint")}</DialogDescription>
          </DialogHeader>
          <ReasonField
            id={`reject-${documentId}`}
            label={t("reason")}
            value={reason}
            onChange={setReason}
            placeholder={t("rejectPlaceholder")}
          />
          {errorBox}
          <DialogFooter>
            <Button variant="secondary" size="lg" onClick={() => openChange(null)}>
              {tRoot("actions.cancel")}
            </Button>
            <Button size="lg" disabled={pending || reason.trim() === ""} onClick={() => submit(false)}>
              {t("rejectConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
              {tRoot("actions.cancel")}
            </Button>
            <Button variant="destructive" size="lg" disabled={pending} onClick={() => submit(true)}>
              {t("approveConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
