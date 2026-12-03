"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { runNightly } from "../actions";
import type { NightlyResult } from "../setups";
import { useDevError } from "./setup-list";

export function NightlyForm({ defaultDate }: { defaultDate: string }) {
  const t = useTranslations("devtools.nightly");
  const showError = useDevError();
  const [pending, startTransition] = useTransition();
  const [date, setDate] = useState(defaultDate);
  const [result, setResult] = useState<NightlyResult | null>(null);

  function run(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const res = await runNightly(date);
      if (res.ok) setResult(res.data);
      else showError(res.code);
    });
  }

  return (
    <form onSubmit={run} className="grid gap-3">
      <div className="flex items-end gap-3">
        <Field label={t("date")} htmlFor="nightly-date" className="min-w-0 flex-1">
          <Input id="nightly-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Button type="submit" variant="secondary" className="min-h-12" disabled={pending} aria-busy={pending}>
          {t("run")}
        </Button>
      </div>
      <p className="text-help text-muted-foreground">{t("warning")}</p>
      <div role="status" className="empty:hidden">
        {result ? (
          <p className="rounded-md bg-success px-3 py-2 text-meta font-medium text-success-foreground">{t("result", { ...result })}</p>
        ) : null}
      </div>
    </form>
  );
}
