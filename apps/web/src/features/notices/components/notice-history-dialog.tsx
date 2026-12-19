"use client";

import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatThaiDate, formatThaiDateTimeText } from "@/lib/utils";
import type { NoticeEdit } from "../shared";

/**
 * "ดูประวัติการแก้" (D12): every earlier version of one notice, newest edit first: who changed it, when, what it said
 * before and until when it was set to show. The notice's current text is in the list row itself.
 */
export function NoticeHistoryDialog({ edits }: { edits: NoticeEdit[] }) {
  const t = useTranslations("notices.history");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="-my-2.5 inline-flex min-h-11 items-center rounded-sm text-meta font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          {t("button", { count: edits.length })}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="leading-snug">{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <ol className="grid gap-4">
          {edits.map((e, n) => (
            <li key={`${e.editedAt}-${n}`} className="grid gap-2 border-t pt-3 first:border-t-0 first:pt-0">
              <p className="text-label font-semibold">
                {t("by", { name: e.editedByName ?? t("someone"), when: formatThaiDateTimeText(e.editedAt) })}
              </p>
              <div className="grid gap-0.5">
                <p className="text-meta text-muted-foreground">{e.beforeImportant ? t("beforeImportant") : t("before")}</p>
                <blockquote className="rounded-md bg-muted p-3.5 text-label break-words whitespace-pre-line">{e.beforeBody}</blockquote>
              </div>
              {e.beforeShowUntil ? (
                <p className="text-meta text-muted-foreground">{t("showUntilBefore", { date: formatThaiDate(e.beforeShowUntil) })}</p>
              ) : null}
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
