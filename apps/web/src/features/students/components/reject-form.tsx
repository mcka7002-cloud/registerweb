"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useRunAction } from "@/features/admin/use-run-action";
import { rejectRegistration } from "../actions";

/** "ไม่รับ" a registration with a reason the parent sees (Danger button). */
export function RejectForm({ registrationId }: { registrationId: string }) {
  const t = useTranslations("students.review");
  const router = useRouter();
  const [reason, setReason] = useState("");
  const { pending, run } = useRunAction();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => rejectRegistration({ registration_id: registrationId, reason }),
      () => {
        toast.success(t("rejected"));
        router.push("/staff/registrations");
      },
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <Field label={t("reason")} htmlFor={`r-reason-${registrationId}`} required>
        <Input
          id={`r-reason-${registrationId}`}
          required
          placeholder={t("reasonPlaceholder")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <Button type="submit" variant="danger" size="lg" disabled={pending || reason.trim() === ""} className="justify-self-start">
        {t("reject")}
      </Button>
    </form>
  );
}
