"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn, errorKey } from "@/lib/utils";
import { staffCheckin } from "../actions";

const QUICK = ["forgot", "broken", "scanFailed", "other"] as const;
type Quick = (typeof QUICK)[number];

/**
 * "เช็คชื่อแทน" (Figma T1b): a Secondary button that opens a bottom sheet on phones (centred dialog from sm up) with
 * reason chips and one red confirm → `staff_checkin`. "อื่น ๆ" asks for the reason in words.
 */
export function CheckinSheet({
  sessionId,
  studentId,
  studentLabel,
  classTime,
  size = "default",
  className,
}: {
  sessionId: string;
  studentId: string;
  /** name in the sheet title, e.g. the nickname */
  studentLabel: string;
  /** "17:00–18:00 น." under the title */
  classTime: string;
  /** "lg" = L button (D3 header); default M, 44 px tall on phones */
  size?: "default" | "lg";
  className?: string;
}) {
  const t = useTranslations("attendance.checkin");
  const tr = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [quick, setQuick] = useState<Quick | null>(null);
  const [other, setOther] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const reason = quick === "other" ? other.trim() : quick ? t(`quick.${quick}`) : "";

  function onOpenChange(v: boolean) {
    setOpen(v);
    if (!v) {
      setQuick(null);
      setOther("");
      setProblem(null);
    }
  }

  function submit() {
    setProblem(null);
    startTransition(async () => {
      const res = await staffCheckin({ client_uuid: crypto.randomUUID(), session_id: sessionId, student_id: studentId, reason });
      if (!res.ok) {
        toast.error(tr(errorKey(res.code)));
        return;
      }
      const d = res.data;
      if (d.status === "ok") {
        const name = d.student || studentLabel;
        toast.success(d.remaining == null ? t("okUnlimited", { name }) : t("okRemaining", { name, count: d.remaining }));
        onOpenChange(false);
        router.refresh();
      } else if (d.status === "duplicate") {
        toast.info(t("duplicate"));
        onOpenChange(false);
        router.refresh();
      } else {
        setProblem(t("rejected", { problem: d.problem ?? "" }));
      }
    });
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Trigger asChild>
        <Button variant="outline" size={size} className={cn(size === "default" && "min-h-11 sm:min-h-10", className)}>
          {t("button")}
        </Button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-dojang/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className={cn(
            "fixed z-50 flex flex-col gap-4 bg-card px-5 pt-3 pb-[max(2rem,env(safe-area-inset-bottom))] outline-none",
            "inset-x-0 bottom-0 rounded-t-3xl data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom",
            "sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:p-6 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=open]:zoom-in-95",
          )}
        >
          <div className="flex justify-center sm:hidden" aria-hidden>
            <span className="h-1 w-10 rounded-[2px] bg-border" />
          </div>
          <DialogPrimitive.Close
            className="absolute top-3 right-3 hidden size-10 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none sm:flex"
            aria-label={tr("actions.close")}
          >
            <XIcon className="size-4" aria-hidden />
          </DialogPrimitive.Close>
          <DialogPrimitive.Title className="font-heading text-[22px] leading-[1.35] font-medium">
            {t("sheetTitle", { name: studentLabel })}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="text-meta text-muted-foreground">
            {t("sheetHint", { time: classTime })}
          </DialogPrimitive.Description>
          <div role="radiogroup" aria-label={t("reason")} className="flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <ChoiceChip key={q} role="radio" selected={quick === q} onClick={() => setQuick(q)}>
                {t(`quick.${q}`)}
              </ChoiceChip>
            ))}
          </div>
          {quick === "other" ? (
            <Field label={t("reason")} htmlFor={`checkin-other-${studentId}`} required>
              <Input
                id={`checkin-other-${studentId}`}
                value={other}
                maxLength={500}
                autoFocus
                onChange={(e) => setOther(e.target.value)}
                placeholder={t("reasonPlaceholder")}
              />
            </Field>
          ) : null}
          {problem ? (
            <p role="alert" className="rounded-md bg-primary-soft px-4 py-3 text-label font-semibold text-primary">
              {problem}
            </p>
          ) : null}
          <Button size="lg" className="w-full" disabled={pending || reason === ""} onClick={submit}>
            {t("submit")}
          </Button>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
