"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import { inlineParts, type DemoScript, type DemoStep } from "../steps";
import { OpenLink } from "./open-link";

type Result = "pass" | "fail";
type Results = Record<string, Result>;

/** Results live in this browser only; every copy of the list on the page follows the same store. */
const KEY = "registerweb-dev-results";
const EMPTY = "{}";
const listeners = new Set<() => void>();

function readResults(): string {
  try {
    return localStorage.getItem(KEY) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

function writeResults(results: Results) {
  localStorage.setItem(KEY, JSON.stringify(results));
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  window.addEventListener("storage", notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}

function parseResults(raw: string): Results {
  try {
    return JSON.parse(raw) as Results;
  } catch {
    return {};
  }
}

function Cell({ text }: { text: string }) {
  return inlineParts(text).map((part, i) =>
    part.style === "bold" ? (
      <strong key={i} className="font-semibold text-foreground">
        {part.text}
      </strong>
    ) : part.style === "code" ? (
      <code key={i} className="rounded bg-muted px-1 py-0.5 text-[0.92em] break-words">
        {part.text}
      </code>
    ) : (
      part.text
    ),
  );
}

function StepRow({
  step,
  port,
  result,
  onResult,
}: {
  step: DemoStep;
  port: string;
  result: Result | undefined;
  onResult: (result: Result | null) => void;
}) {
  const t = useTranslations("devtools");
  return (
    <li className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[2.5rem_minmax(0,1fr)]">
      <p className="text-label font-semibold tabular-nums">{step.number}</p>
      <div className="grid min-w-0 gap-2">
        <p className="text-meta font-medium text-muted-foreground">{step.who}</p>
        <p className="text-label">
          <Cell text={step.todo} />
        </p>
        <p className="text-meta text-muted-foreground">
          <span className="font-semibold text-foreground">{t("steps.expect")}</span> <Cell text={step.expect} />
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {step.users.map((user) => (
            <OpenLink key={user} user={user} port={port} step={step.id}>
              {t("steps.open", { user: t(`users.${user}`) })}
            </OpenLink>
          ))}
          {step.users.length === 0 ? <StatusPill>{t("steps.cloudOnly")}</StatusPill> : null}
          <div role="group" aria-label={t("steps.resultLabel", { number: step.number })} className="flex gap-1 sm:ml-auto">
            {(["pass", "fail"] as const).map((value) => (
              <Button
                key={value}
                type="button"
                variant="secondary"
                size="sm"
                aria-pressed={result === value}
                onClick={() => onResult(result === value ? null : value)}
                className={cn(
                  "text-muted-foreground",
                  value === "pass" && "aria-pressed:bg-success aria-pressed:text-success-foreground",
                  value === "fail" && "aria-pressed:bg-primary-soft aria-pressed:text-primary-press",
                )}
              >
                {t(`steps.${value}`)}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </li>
  );
}

export function StepList({ scripts, port }: { scripts: DemoScript[]; port: string }) {
  const t = useTranslations("devtools.steps");
  const results = parseResults(useSyncExternalStore(subscribe, readResults, () => EMPTY));

  const steps = scripts.flatMap((s) => s.steps);
  const pass = steps.filter((s) => results[s.id] === "pass").length;
  const fail = steps.filter((s) => results[s.id] === "fail").length;

  function setResult(id: string, result: Result | null) {
    const next = { ...results };
    if (result) next[id] = result;
    else delete next[id];
    writeResults(next);
  }

  return (
    <section aria-labelledby="steps-title" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 id="steps-title" className="text-card-title font-semibold">
            {t("title")}
          </h2>
          <p role="status" className="text-meta text-muted-foreground tabular-nums">
            {t("summary", { pass, fail, left: steps.length - pass - fail })}
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" disabled={pass + fail === 0} onClick={() => writeResults({})}>
          {t("clear")}
        </Button>
      </div>
      {scripts.length === 0 ? <p className="text-label text-muted-foreground">{t("empty")}</p> : null}
      {scripts.map((script) => (
        <Card key={script.doc}>
          <CardHeader>
            <CardTitle>{script.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="divide-y">
              {script.steps.map((step) => (
                <StepRow key={step.id} step={step} port={port} result={results[step.id]} onResult={(r) => setResult(step.id, r)} />
              ))}
            </ol>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}
