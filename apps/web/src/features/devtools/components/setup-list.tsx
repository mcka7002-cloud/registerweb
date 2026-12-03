"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runSetup } from "../actions";
import { SETUPS, type SetupName, type SetupResult } from "../setups";
import { OpenLink } from "./open-link";

/** Message for a failed panel action; codes without their own text point at the dev server log. */
export function useDevError() {
  const t = useTranslations("devtools.errors");
  return (code: string) => toast.error(t.has(code) ? t(code) : t("UNKNOWN"));
}

export function SetupList({ port }: { port: string }) {
  const t = useTranslations("devtools");
  const showError = useDevError();
  const [pending, startTransition] = useTransition();
  const [running, setRunning] = useState<SetupName | null>(null);
  const [results, setResults] = useState<Partial<Record<SetupName, SetupResult>>>({});

  function create(name: SetupName) {
    setRunning(name);
    startTransition(async () => {
      const res = await runSetup(name);
      if (res.ok) setResults((all) => ({ ...all, [name]: res.data }));
      else showError(res.code);
      setRunning(null);
    });
  }

  return (
    <ul className="divide-y">
      {SETUPS.map(({ name, opens }) => {
        const result = results[name];
        return (
          <li key={name} className="grid gap-2 py-3 first:pt-0 last:pb-0">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-label font-semibold">{t(`setups.${name}`)}</p>
                <p className="text-meta text-muted-foreground">{t(`setups.${name}Hint`)}</p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pending}
                aria-busy={running === name}
                aria-label={t("setups.createLabel", { name: t(`setups.${name}`) })}
                onClick={() => create(name)}
              >
                {t("setups.create")}
              </Button>
            </div>
            <div role="status" className="empty:hidden">
              {result ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-success px-3 py-2 text-success-foreground">
                  <p className="min-w-0 flex-1 text-meta font-medium">
                    {result.code
                      ? t("setups.createdStudent", { code: result.code, nickname: result.nickname ?? "" })
                      : t("setups.createdClass", { time: result.class_time ?? "" })}
                    {result.code && result.class_time ? ` · ${t("setups.class", { time: result.class_time })}` : null}
                  </p>
                  <OpenLink
                    user={opens.user}
                    port={port}
                    {...(opens.page === "student" ? { student: result.student_id } : { page: opens.page })}
                  >
                    {t("open", { user: t(`users.${opens.user}`) })}
                  </OpenLink>
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
