"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/choice-chip";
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
import { errorKey } from "@/lib/utils";
import { requestVoid } from "../actions";

const REASONS = ["wrongPerson", "wrongAmount", "wrongItem", "other"] as const;
type ReasonKey = (typeof REASONS)[number];

/**
 * "ขอยกเลิกใบเสร็จ" (Figma D6b): staff pick a reason chip and may add detail for the ผู้ดูแลระบบ. The reason sent to
 * `requestVoid` is "<chip> · <detail>" ("อื่น ๆ" needs the detail and sends it alone).
 */
export function RequestVoidDialog({ documentId, docNo }: { documentId: string; docNo: string }) {
  const t = useTranslations("control.void");
  const tRoot = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reasonKey, setReasonKey] = useState<ReasonKey | null>(null);
  const [detail, setDetail] = useState("");
  const [pending, startTransition] = useTransition();

  const trimmed = detail.trim();
  const needsDetail = reasonKey === "other" && trimmed === "";
  const reason = reasonKey === null ? "" : reasonKey === "other" ? trimmed : [t(`reasons.${reasonKey}`), trimmed].filter(Boolean).join(" · ");

  function onOpenChange(next: boolean) {
    if (next) {
      setReasonKey(null);
      setDetail("");
    }
    setOpen(next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reason === "") return;
    startTransition(async () => {
      const res = await requestVoid({ document_id: documentId, reason });
      if (!res.ok) {
        toast.error(tRoot(errorKey(res.code)));
        return;
      }
      toast.success(t("sent"));
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="lg">
          {t("request")}
        </Button>
      </DialogTrigger>
      <DialogContent className="gap-[18px] p-8 sm:max-w-[600px]">
        <form onSubmit={submit} className="grid gap-[18px]">
          <DialogHeader className="gap-[18px]">
            <DialogTitle className="text-2xl leading-[1.35]">{t("requestTitle", { docNo })}</DialogTitle>
            <DialogDescription className="text-label">{t("requestHint")}</DialogDescription>
          </DialogHeader>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-meta font-semibold">{t("reason")}</legend>
            <div role="radiogroup" aria-label={t("reason")} className="flex flex-wrap gap-2">
              {REASONS.map((key) => (
                <ChoiceChip
                  key={key}
                  role="radio"
                  selected={reasonKey === key}
                  onClick={() => setReasonKey(key)}
                  className="min-h-10 py-2 text-meta"
                >
                  {t(`reasons.${key}`)}
                </ChoiceChip>
              ))}
            </div>
          </fieldset>
          <Field
            label={t("detail")}
            htmlFor="void-detail"
            error={needsDetail && detail !== "" ? t("detailRequired") : undefined}
            hint={reasonKey === "other" ? t("detailRequired") : undefined}
          >
            <Input
              id="void-detail"
              value={detail}
              maxLength={400}
              placeholder={t("detailPlaceholder")}
              onChange={(e) => setDetail(e.target.value)}
            />
          </Field>
          <p className="flex items-start gap-2.5 rounded-md bg-muted p-3.5 text-meta text-foreground">
            <CircleAlert className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
            {t("rule")}
          </p>
          <DialogFooter className="gap-3">
            <Button type="button" variant="secondary" size="lg" onClick={() => setOpen(false)}>
              {tRoot("actions.cancel")}
            </Button>
            <Button type="submit" variant="danger" size="lg" disabled={pending || reason === "" || needsDetail}>
              {t("send")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
