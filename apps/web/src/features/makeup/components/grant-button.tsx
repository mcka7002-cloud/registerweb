"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useRunAction } from "@/features/admin/use-run-action";
import { ReasonField } from "@/features/attendance/components/reason-field";
import { grantMakeup } from "../actions";

/** "ให้สิทธิ์ชดเชย" with a reason (answer 84). */
export function GrantButton({ bookingId, line }: { bookingId: string; line: string }) {
  const t = useTranslations("makeup");
  const { pending, run } = useRunAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      <Button variant="outline" size="lg" aria-label={`${t("grant")} ${line}`} onClick={() => setOpen(true)}>
        {t("grant")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("grantTitle")}</DialogTitle>
            <DialogDescription>{line}</DialogDescription>
          </DialogHeader>
          <ReasonField id={`grant-${bookingId}`} label={t("reason")} value={reason} onChange={setReason} placeholder={t("reasonPlaceholder")} />
          <p className="text-meta text-muted-foreground">{t("reasonNote")}</p>
          <DialogFooter>
            <Button variant="outline" size="lg" onClick={() => setOpen(false)}>
              {t("keepClosed")}
            </Button>
            <Button
              size="lg"
              disabled={pending || reason.trim() === ""}
              onClick={() =>
                run(
                  () => grantMakeup({ booking_id: bookingId, reason }),
                  () => {
                    setOpen(false);
                    setReason("");
                    toast.success(t("granted"));
                  },
                )
              }
            >
              {t("grant")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
