"use client";

import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export interface PhoneHistoryRow {
  id: string;
  /** "15 ธ.ค. 2569 เวลา 10:12 น." */
  when: string;
  /** "ผู้ปกครองแก้เอง" */
  by: string;
  before: string;
  after: string;
}

/** "ดูประวัติ" under a guardian's numbers (D3e): every change, newest first, before → after. */
export function PhoneHistoryDialog({ guardianName, rows }: { guardianName: string; rows: PhoneHistoryRow[] }) {
  const t = useTranslations("contact");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="-my-2.5 inline-flex min-h-11 items-center rounded-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          {t("note.history")}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="leading-snug">{t("history.title")}</DialogTitle>
          <DialogDescription>{t("history.description", { name: guardianName })}</DialogDescription>
        </DialogHeader>
        <ol className="grid gap-3">
          {rows.map((r) => (
            <li key={r.id} className="grid gap-1 border-t pt-3 first:border-t-0 first:pt-0">
              <p className="text-label font-semibold">{r.when}</p>
              <p className="text-meta text-muted-foreground">{r.by}</p>
              <p className="flex flex-wrap items-center gap-x-2 text-label tabular-nums">
                <span className="text-muted-foreground line-through">
                  <span className="sr-only">{t("history.before")} </span>
                  {r.before}
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span>
                  <span className="sr-only">{t("history.after")} </span>
                  {r.after}
                </span>
              </p>
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
