"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useRunAction } from "@/features/admin/use-run-action";
import { formatThaiDate } from "@/lib/utils";
import { takeLeave, type LeaveOutcome } from "../actions";

/** "ลาคลาสนี้" / "ลาแทน": shows what the leave gives (answers 59 and 71) before anything is recorded. */
export function LeaveButton({ bookingId, day, label }: { bookingId: string; day: string; label: string }) {
  const t = useTranslations("makeup");
  const { pending, run } = useRunAction();
  const [preview, setPreview] = useState<LeaveOutcome | null>(null);

  const commit = () =>
    run(
      () => takeLeave({ booking_id: bookingId, commit: true }),
      () => {
        setPreview(null);
        toast.success(t("done"));
      },
    );

  return (
    <>
      <Button
        variant="outline"
        size="lg"
        disabled={pending}
        aria-label={`${label} ${day}`}
        onClick={() => run(() => takeLeave({ booking_id: bookingId, commit: false }), setPreview)}
      >
        {label}
      </Button>
      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        {preview ? (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("leaveTitle", { date: day })}</DialogTitle>
              <DialogDescription>
                {preview.outcome === "right" && preview.deadline
                  ? t("willGet", { date: formatThaiDate(preview.deadline) })
                  : preview.outcome === "lost"
                    ? t.rich("willLose", { b: (chunks) => <strong className="text-foreground">{chunks}</strong> })
                    : t("free")}
              </DialogDescription>
            </DialogHeader>
            {preview.outcome === "lost" && preview.left !== null && preview.total !== null ? (
              <p className="text-label">{t("leftAfter", { left: preview.left, total: preview.total })}</p>
            ) : null}
            <p className="text-meta text-muted-foreground">{t("noUndo")}</p>
            <DialogFooter>
              <Button variant="outline" size="lg" onClick={() => setPreview(null)}>
                {t("keep")}
              </Button>
              <Button size="lg" disabled={pending} onClick={commit}>
                {t(preview.outcome === "lost" ? "confirmLost" : "confirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
