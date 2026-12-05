"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useRunAction } from "@/features/admin/use-run-action";
import { ReasonField } from "@/features/control/components/reason-field";
import { cn } from "@/lib/utils";
import { unlinkParent } from "../actions";

const KINDS = ["wrong", "other"] as const;
type Kind = (typeof KINDS)[number];

/** "ยกเลิกการเชื่อม": why decides whether what the person filled in and consented to is removed, so nothing is chosen beforehand. */
export function UnlinkDialog({ studentId, accountId, accountName }: { studentId: string; accountId: string; accountName: string }) {
  const t = useTranslations("claim.unlink");
  const tRoot = useTranslations();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const [reason, setReason] = useState("");
  const { pending, run } = useRunAction();

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setKind(null);
      setReason("");
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!kind) return;
    run(
      () => unlinkParent({ studentId, accountId, wrongPerson: kind === "wrong", reason }),
      () => {
        toast.success(t("done", { name: accountName }));
        setOpen(false);
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="-ml-3.5 min-h-11 text-primary" aria-label={t("openFor", { name: accountName })}>
          {t("open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader className="pr-8 text-left">
            <DialogTitle className="leading-snug">{t("title")}</DialogTitle>
            <DialogDescription>{t("lead", { name: accountName })}</DialogDescription>
          </DialogHeader>
          <div role="radiogroup" aria-label={t("kindLabel")} className="grid gap-2">
            {KINDS.map((k) => (
              <label
                key={k}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-md border px-4 py-3 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                  kind === k ? "border-foreground bg-muted" : "hover:bg-muted",
                )}
              >
                <input
                  type="radio"
                  name={`unlink-${accountId}`}
                  value={k}
                  checked={kind === k}
                  onChange={() => setKind(k)}
                  className="mt-1 size-5 shrink-0 accent-foreground"
                />
                <span className="grid gap-0.5">
                  <span className="text-label font-semibold">{t(`${k}.title`)}</span>
                  <span className="text-meta text-muted-foreground">{t(`${k}.body`)}</span>
                </span>
              </label>
            ))}
          </div>
          <ReasonField
            id={`unlink-reason-${accountId}`}
            label={t("reason")}
            value={reason}
            onChange={setReason}
            placeholder={t("reasonPlaceholder")}
          />
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)}>
              {tRoot("actions.close")}
            </Button>
            <Button type="submit" variant="destructive" size="lg" disabled={pending || kind === null || reason.trim() === ""}>
              {t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
