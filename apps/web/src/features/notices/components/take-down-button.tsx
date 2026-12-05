"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { errorKey } from "@/lib/utils";
import { takeDownNotice } from "../actions";

/** D12 "เอาลง": asks once, then `take_down_notice`. The row stays in the list as "เอาลงแล้ว โดย …". */
export function TakeDownButton({ noticeId, body }: { noticeId: string; body: string }) {
  const t = useTranslations("notices.takeDown");
  const tc = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      const res = await takeDownNotice({ notice_id: noticeId });
      if (res.ok) {
        toast.success(t("done"));
        setOpen(false);
        router.refresh();
        return;
      }
      toast.error(tc(errorKey(res.code)));
      // ALREADY_DOWN: someone else took it down meanwhile; show the list as it is now.
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="-mx-2 min-h-11 text-primary hover:bg-primary-soft" aria-label={t("buttonFor", { body: [...body].length > 40 ? `${[...body].slice(0, 40).join("")}…` : body })}
        >
          {t("button")}
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="p-5 sm:max-w-[520px] sm:p-8">
        <DialogHeader>
          <DialogTitle className="text-left text-2xl leading-[1.35]">{t("title")}</DialogTitle>
          <DialogDescription className="text-left text-label">{t("body")}</DialogDescription>
        </DialogHeader>
        <blockquote className="rounded-md bg-muted p-3.5 text-label break-words whitespace-pre-line">{body}</blockquote>
        <DialogFooter className="gap-3">
          <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)}>
            {tc("actions.cancel")}
          </Button>
          <Button type="button" variant="destructive" size="lg" disabled={pending} onClick={submit}>
            {t("submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
