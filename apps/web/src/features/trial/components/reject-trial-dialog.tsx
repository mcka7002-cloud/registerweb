"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { RejectForm } from "@/features/students/components/reject-form";
import { cn } from "@/lib/utils";

/** "ไม่รับ" (Quiet button, T2 next step and D4 header): the reject-registration form in a dialog. */
export function RejectTrialDialog({ registrationId, className }: { registrationId: string; className?: string }) {
  const t = useTranslations("trial.next");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" className={cn("min-h-11 sm:min-h-10", className)}>
          {t("reject")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("rejectTitle")}</DialogTitle>
          <DialogDescription>{t("rejectDescription")}</DialogDescription>
        </DialogHeader>
        <RejectForm registrationId={registrationId} />
      </DialogContent>
    </Dialog>
  );
}
