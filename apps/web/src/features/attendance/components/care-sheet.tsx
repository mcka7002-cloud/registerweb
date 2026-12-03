"use client";

import { useTranslations } from "next-intl";
import { Phone, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { StatusPill } from "@/components/ui/status-pill";
import type { Care } from "../care";

/** "0812345678" → "081-234-5678"; anything else stays as it was typed. */
const phoneText = (p: string) => p.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");

/**
 * "ข้อควรระวัง" mark beside a name on the class roster (Figma T1c). One tap opens the note and the phone button (T1d):
 * a bottom sheet on phones, a centred dialog from sm up.
 */
export function CareSheet({ name, care }: { name: string; care: Care }) {
  const t = useTranslations("attendance.care");
  const tr = useTranslations("actions");

  return (
    <Dialog>
      <DialogTrigger
        aria-label={t("title", { name })}
        // The pill stays small like the others in the row; the area around it makes the target 44 px high.
        className="relative shrink-0 rounded-full outline-none after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2 focus-visible:ring-[3px] focus-visible:ring-ring/40"
      >
        <StatusPill tone="warn">{t("mark")}</StatusPill>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="max-h-[85dvh] overflow-y-auto max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-3xl max-sm:rounded-b-none max-sm:border-0 max-sm:px-5 max-sm:pt-3 max-sm:pb-[max(2rem,env(safe-area-inset-bottom))] max-sm:data-[state=closed]:slide-out-to-bottom max-sm:data-[state=open]:slide-in-from-bottom sm:max-w-md"
      >
        <div className="flex justify-center sm:hidden" aria-hidden>
          <span className="h-1 w-10 rounded-[2px] bg-border" />
        </div>
        <DialogTitle className="pr-12 font-heading text-[22px] leading-[1.35] font-medium break-words">{t("title", { name })}</DialogTitle>
        <DialogDescription className="text-meta">{t("hint")}</DialogDescription>
        <p className="rounded-md bg-muted px-4 py-3 text-body break-words whitespace-pre-wrap">{care.note}</p>
        {care.phone ? (
          <Button asChild size="lg" className="h-auto w-full whitespace-normal">
            <a href={`tel:${care.phone.replace(/[^\d+]/g, "")}`}>
              <Phone aria-hidden />
              <span className="min-w-0 break-words">
                {care.contact ? t("call", { contact: care.contact, phone: phoneText(care.phone) }) : t("callNoName", { phone: phoneText(care.phone) })}
              </span>
            </a>
          </Button>
        ) : (
          <p className="text-label text-muted-foreground">{care.contact ? t("noPhone", { contact: care.contact }) : t("noContact")}</p>
        )}
        <DialogClose
          aria-label={tr("close")}
          className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          <XIcon className="size-5" aria-hidden />
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
