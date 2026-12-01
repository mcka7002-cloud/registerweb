"use client";

import { useTranslations } from "next-intl";
import { ImageOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Slip card for the review detail (Figma D1 "Slip image"): the slip (signed URL) in a 300 px card, then the Quiet
 * "ดูสลิปขนาดใหญ่" button that opens it full size.
 */
export function SlipImage({ url, className }: { url: string | null; className?: string }) {
  const t = useTranslations("cashier");
  if (!url) {
    return (
      <div
        className={cn(
          "flex aspect-[3/4] w-full max-w-[300px] flex-col items-center justify-center gap-2 rounded-2xl border bg-muted text-meta text-muted-foreground",
          className,
        )}
      >
        <ImageOff className="size-6" aria-hidden />
        {t("noSlip")}
      </div>
    );
  }
  return (
    <div className={cn("flex w-full max-w-[300px] flex-col items-start gap-2.5", className)}>
      <div className="w-full overflow-hidden rounded-2xl border bg-card p-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from local/hosted storage */}
        <img src={url} alt={t("slip")} className="mx-auto max-h-[340px] w-full rounded-md object-contain" />
      </div>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="secondary">{t("slipOpen")}</Button>
        </DialogTrigger>
        <DialogContent className="max-h-[95vh] overflow-auto sm:max-w-2xl">
          <DialogTitle>{t("slip")}</DialogTitle>
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
          <img src={url} alt={t("slip")} className="mx-auto h-auto max-w-full rounded-md" />
        </DialogContent>
      </Dialog>
    </div>
  );
}
