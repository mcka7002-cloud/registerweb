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
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { useRunAction } from "@/features/admin/use-run-action";
import { CONSENT_VERSION } from "@/features/register/consent";
import { setConsent } from "@/features/register/consent-actions";

type Kind = "health" | "publish";
type Answer = "yes" | "no";

/** "บันทึกความยินยอมจากเอกสาร": staff copy a consent the parent signed on paper; where it came from is required. */
export function PaperConsentDialog({ studentId }: { studentId: string }) {
  const t = useTranslations("students.consent");
  const tc = useTranslations();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("health");
  const [answer, setAnswer] = useState<Answer>("yes");
  const [note, setNote] = useState("");
  const { pending, run } = useRunAction();

  function onOpenChange(next: boolean) {
    if (next) {
      setKind("health");
      setAnswer("yes");
      setNote("");
    }
    setOpen(next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => setConsent({ student_id: studentId, kind, granted: answer === "yes", note }),
      () => {
        toast.success(tc("status.saved"));
        setOpen(false);
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-11 w-fit sm:min-h-10">
          {t("paper")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader className="pr-6 text-left">
            <DialogTitle className="leading-snug">{t("paper")}</DialogTitle>
            <DialogDescription>{t("paperHint", { version: CONSENT_VERSION })}</DialogDescription>
          </DialogHeader>
          <Field label={<span id="paper-kind">{t("paperKind")}</span>}>
            <Segmented<Kind>
              fill
              aria-labelledby="paper-kind"
              value={kind}
              onValueChange={setKind}
              options={[
                { value: "health", label: t("student.health") },
                { value: "publish", label: t("student.publish") },
              ]}
            />
          </Field>
          <Field label={<span id="paper-answer">{t("paperAnswer")}</span>}>
            <Segmented<Answer>
              fill
              aria-labelledby="paper-answer"
              value={answer}
              onValueChange={setAnswer}
              options={[
                { value: "yes", label: t("yes") },
                { value: "no", label: t("no") },
              ]}
            />
          </Field>
          {kind === "health" && answer === "no" ? (
            <p role="status" className="rounded-md bg-warning px-4 py-3 text-label font-medium text-warning-foreground">
              {t("paperDeletes")}
            </p>
          ) : null}
          <Field label={t("paperSource")} htmlFor="paper-source" required>
            <Input
              id="paper-source"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("paperSourcePlaceholder")}
              maxLength={200}
              autoComplete="off"
              required
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)}>
              {tc("actions.cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending || note.trim() === ""}>
              {tc("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
