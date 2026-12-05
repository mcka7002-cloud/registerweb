"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { setConsent } from "@/features/register/consent-actions";
import { errorKey } from "@/lib/utils";
import { Phrases } from "./screen-parts";

/**
 * Turns one consent on or off, always after a dialog. Off: says what happens. On: shows the same text as the
 * registration form, because the consent is stored with the version of that text.
 */
export function ConsentButton({
  studentId,
  kind,
  granted,
  adult,
}: {
  studentId: string;
  kind: "health" | "publish";
  granted: boolean;
  /** 20 or older: the text in the first person, as on the form. */
  adult: boolean;
}) {
  const t = useTranslations("portal.consent");
  const tf = useTranslations(adult ? "register.adult" : "register.fields");
  const tr = useTranslations();
  const [open, setOpen] = useState(false);
  // What the open dialog asks. The page refreshes `granted` before the dialog has closed.
  const [turnOff, setTurnOff] = useState(granted);
  const [pending, startTransition] = useTransition();
  const label = (off: boolean) => (off ? t("withdraw") : t("give"));

  function onOpenChange(next: boolean) {
    if (next) setTurnOff(granted);
    setOpen(next);
  }

  function submit() {
    startTransition(async () => {
      const res = await setConsent({ student_id: studentId, kind, granted: !turnOff });
      if (!res.ok) {
        toast.error(tr(errorKey(res.code)));
        return;
      }
      toast.success(turnOff ? t(`${kind}.withdrawn`) : t(`${kind}.given`));
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-11" aria-label={`${label(granted)} ${t(`${kind}.title`)}`}>
          {label(granted)}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="leading-snug">{turnOff ? t(`${kind}.confirmTitle`) : <Phrases text={tf(`${kind}Title`)} />}</DialogTitle>
          <DialogDescription className="text-label">{turnOff ? t(`${kind}.confirm`) : tf(kind)}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" size="lg">
              {tr("actions.cancel")}
            </Button>
          </DialogClose>
          <Button size="lg" disabled={pending} onClick={submit}>
            {label(turnOff)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
