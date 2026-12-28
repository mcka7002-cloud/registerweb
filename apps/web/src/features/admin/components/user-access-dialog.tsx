"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DIALOG_CLASS, DIALOG_TITLE_CLASS } from "./template-dialog";
import { UserAccessForm, type UserAccessProps } from "./user-access-form";

/** The access form in a dialog; `trigger` is the button that opens it. The form is remounted on every opening. */
export function UserAccessDialog({ trigger, ...props }: UserAccessProps & { trigger: React.ReactNode }) {
  const t = useTranslations("admin.users");
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={DIALOG_CLASS}>
        <DialogHeader className="gap-1">
          <DialogTitle className={DIALOG_TITLE_CLASS}>{t("editTitle")}</DialogTitle>
          <DialogDescription className="text-label">
            {props.user.full_name} · {props.user.email}
          </DialogDescription>
        </DialogHeader>
        <UserAccessForm {...props} onCancel={() => setOpen(false)} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
