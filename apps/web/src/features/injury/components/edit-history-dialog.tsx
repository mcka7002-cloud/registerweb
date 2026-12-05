"use client";

import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export interface HistoryStep {
  /** "แก้โดย ครูเอ ทดสอบ · 16 ธ.ค. 18:05 น." */
  title: string;
  changes: { label: string; before: string; after: string }[];
}

/** "ดูประวัติการแก้" (D3e): every edit of one injury record, newest first, with the old and the new value of each field. */
export function EditHistoryDialog({ steps }: { steps: HistoryStep[] }) {
  const t = useTranslations("injury");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="-my-2.5 inline-flex min-h-11 items-center rounded-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          {t("card.history")}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="leading-snug">{t("history.title")}</DialogTitle>
          <DialogDescription>{t("history.description")}</DialogDescription>
        </DialogHeader>
        <ol className="grid gap-4">
          {steps.map((s, n) => (
            <li key={n} className="grid gap-2 border-t pt-3 first:border-t-0 first:pt-0">
              <p className="text-label font-semibold">{s.title}</p>
              {s.changes.length === 0 ? (
                <p className="text-meta text-muted-foreground">{t("history.noChange")}</p>
              ) : (
                <dl className="grid gap-2">
                  {s.changes.map((c) => (
                    <div key={c.label} className="grid gap-0.5">
                      <dt className="text-meta text-muted-foreground">{c.label}</dt>
                      <dd className="flex flex-wrap items-baseline gap-x-2 text-label break-words">
                        <span className="text-muted-foreground line-through">
                          <span className="sr-only">{t("history.before")} </span>
                          {c.before}
                        </span>
                        <ArrowRight className="size-4 shrink-0 self-center text-muted-foreground" aria-hidden />
                        <span>
                          <span className="sr-only">{t("history.after")} </span>
                          {c.after}
                        </span>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
