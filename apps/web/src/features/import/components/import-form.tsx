"use client";

import Link from "next/link";
import { Fragment, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { CircleAlert, CircleCheck, FileUp, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { StatusPill } from "@/components/ui/status-pill";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTable, TD, TH } from "@/features/admin/components/data-table";
import { cn } from "@/lib/utils";
import { importStudents, type ImportResult, type ImportRowError } from "../actions";
import { MAX_IMPORT_ROWS, parseImportCsv, type ImportColumn, type ImportRow } from "../csv";
import { useImportErrorText, useRowErrorText } from "./use-import-error-text";

type State =
  | { step: "pick" }
  | { step: "preview"; rows: ImportRow[]; result: ImportResult }
  | { step: "done"; created: number };

/** Upload → preview (`import_students` dry run) → import (commit) → result. */
export function ImportForm({ branchId }: { branchId: string }) {
  const t = useTranslations("import");
  const errorText = useImportErrorText();
  const fileRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ step: "pick" });
  const [fileError, setFileError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    setState({ step: "pick" });
    setFileError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setState({ step: "pick" });
    setFileError(null);
    if (!file) return;

    let text: string;
    try {
      text = await file.text();
    } catch {
      setFileError(t("fileErrors.READ_FAILED"));
      return;
    }
    const parsed = parseImportCsv(text);
    if (!parsed.ok) {
      setFileError(
        parsed.error === "MISSING_HEADERS"
          ? t("fileErrors.MISSING_HEADERS", { columns: (parsed.missing ?? []).join(", ") })
          : t("fileErrors.EMPTY_FILE"),
      );
      return;
    }
    if (parsed.rows.length === 0) {
      setFileError(t("fileErrors.NO_ROWS"));
      return;
    }
    if (parsed.rows.length > MAX_IMPORT_ROWS) {
      setFileError(t("fileErrors.TOO_MANY", { count: parsed.rows.length, max: MAX_IMPORT_ROWS }));
      return;
    }

    const rows = parsed.rows;
    startTransition(async () => {
      const res = await importStudents({ branchId, rows, commit: false });
      if (!res.ok) {
        setFileError(errorText(res.code));
        return;
      }
      setState({ step: "preview", rows, result: res.data });
    });
  }

  function commit() {
    if (state.step !== "preview") return;
    const rows = state.rows;
    startTransition(async () => {
      const res = await importStudents({ branchId, rows, commit: true });
      if (!res.ok) {
        toast.error(errorText(res.code));
        return;
      }
      if (res.data.errors.length > 0) {
        // Data changed since the preview (e.g. a code was taken meanwhile): show the new errors.
        setState({ step: "preview", rows, result: res.data });
        return;
      }
      setState({ step: "done", created: res.data.created });
    });
  }

  if (state.step === "done") {
    return (
      <section className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-10 text-center">
        <CircleCheck className="size-10 text-success-foreground" aria-hidden />
        <p className="font-heading text-title-sm">{t("done.title", { count: state.created })}</p>
        <p className="max-w-md text-label text-muted-foreground">{t("done.description")}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Button variant="outline" size="lg" onClick={reset}>
            {t("done.again")}
          </Button>
          <Button asChild size="lg">
            <Link href="/staff/students">{t("done.toStudents")}</Link>
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="grid gap-6">
      <section className="grid gap-3.5 rounded-2xl border bg-card p-6">
          <h2 className="font-sans text-[1.0625rem] font-semibold">{t("step2")}</h2>
          <div className="grid gap-1.5">
            <Label htmlFor="import-file">{t("fileLabel")}</Label>
            <label
              htmlFor="import-file"
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-md border border-dashed border-input bg-muted px-4 py-4 text-label hover:bg-secondary"
            >
              <FileUp className="size-5 text-primary" aria-hidden />
              <span className="text-muted-foreground">{pending ? t("checking") : t("fileHint")}</span>
            </label>
            <input
              ref={fileRef}
              id="import-file"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={pending}
              onChange={onFile}
            />
          </div>
          {fileError ? (
            <p role="alert" className="flex items-start gap-2 text-label font-semibold text-primary">
              <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
              {fileError}
            </p>
          ) : null}
      </section>

      {state.step === "preview" ? (
        <Preview rows={state.rows} result={state.result} pending={pending} onCommit={commit} onReset={reset} />
      ) : null}
    </div>
  );
}

function Preview({
  rows,
  result,
  pending,
  onCommit,
  onReset,
}: {
  rows: ImportRow[];
  result: ImportResult;
  pending: boolean;
  onCommit: () => void;
  onReset: () => void;
}) {
  const t = useTranslations("import");
  const rowErrorText = useRowErrorText();
  const byRow = new Map<number, ImportRowError[]>();
  for (const e of result.errors) byRow.set(e.row, [...(byRow.get(e.row) ?? []), e]);
  const hasErrors = result.errors.length > 0;

  const bad = (rowNo: number, ...fields: ImportColumn[]) =>
    (byRow.get(rowNo) ?? []).some((e) => fields.includes(e.field));
  const cellClass = (isBad: boolean) => cn(TD, isBad && "font-semibold text-primary");
  const shown = (v: string) => v || "–";

  return (
    <section className="grid gap-4 rounded-2xl border bg-card p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-sans text-[1.0625rem] font-semibold">{t("step3")}</h2>
            <p className="text-meta text-muted-foreground">{t("summary", { total: result.total })}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" size="lg" onClick={onReset} disabled={pending}>
              {t("chooseAgain")}
            </Button>
            <Button size="lg" onClick={onCommit} disabled={pending || hasErrors}>
              <Upload aria-hidden />
              {pending ? t("importing") : t("submit", { count: result.total })}
            </Button>
          </div>
        </div>

        {hasErrors ? (
          <p role="alert" className="rounded-md bg-warning px-4 py-3 text-label text-warning-foreground">
            {t("summaryErrors", { rows: byRow.size, count: result.errors.length })}
          </p>
        ) : (
          <p className="rounded-md bg-success px-4 py-3 text-label text-success-foreground">{t("summaryOk")}</p>
        )}

        <DataTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className={cn(TH, "w-16")}>{t("col.row")}</TableHead>
              <TableHead className={TH}>{t("col.name")}</TableHead>
              <TableHead className={TH}>{t("col.code")}</TableHead>
              <TableHead className={TH}>{t("col.belt")}</TableHead>
              <TableHead className={TH}>{t("col.birthDate")}</TableHead>
              <TableHead className={TH}>{t("col.exam")}</TableHead>
              <TableHead className={TH}>{t("col.package")}</TableHead>
              <TableHead className={TH}>{t("col.check")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => {
              const no = i + 1;
              const errs = byRow.get(no) ?? [];
              const tint = errs.length > 0 && "bg-primary-soft/40";
              return (
                <Fragment key={no}>
                  <TableRow className={cn(tint, errs.length > 0 && "border-b-0")}>
                    <TableCell className={cn(TD, "font-medium tabular-nums")}>{no}</TableCell>
                    <TableCell className={cn(cellClass(bad(no, "first_name", "last_name")), "whitespace-normal")}>
                      {shown(`${r.first_name} ${r.last_name}`.trim())}
                      {r.nickname ? <span className="text-muted-foreground"> ({r.nickname})</span> : null}
                      {r.first_name_en || r.last_name_en ? (
                        <span className="block text-meta text-muted-foreground">{`${r.first_name_en} ${r.last_name_en}`.trim()}</span>
                      ) : null}
                    </TableCell>
                    <TableCell className={cellClass(bad(no, "code"))}>
                      {r.code ? r.code.toUpperCase() : <span className="text-muted-foreground">{t("newCode")}</span>}
                    </TableCell>
                    <TableCell className={cellClass(bad(no, "belt"))}>{r.belt || t("defaultBelt")}</TableCell>
                    <TableCell className={cellClass(bad(no, "birth_date"))}>{shown(r.birth_date)}</TableCell>
                    <TableCell className={cn(cellClass(bad(no, "exam_count")), "tabular-nums")}>
                      {r.exam_count ? t("examTimes", { count: r.exam_count }) : "–"}
                    </TableCell>
                    <TableCell className={TD}>
                      <CarriedOver row={r} bad={(field) => bad(no, field)} />
                    </TableCell>
                    <TableCell className={TD}>
                      {errs.length === 0 ? (
                        <StatusPill tone="ok">{t("rowOk")}</StatusPill>
                      ) : (
                        <StatusPill tone="danger">{t("rowErrorsCount", { count: errs.length })}</StatusPill>
                      )}
                    </TableCell>
                  </TableRow>
                  {/* Under the row, over its full width: beside it, the texts would be out of sight on a laptop. */}
                  {errs.length > 0 ? (
                    <TableRow className={cn(tint, "hover:bg-primary-soft/40")}>
                      <TableCell />
                      <TableCell colSpan={7} className="pt-0 pb-3 whitespace-normal">
                        <ul className="grid gap-0.5 text-meta text-primary">
                          {errs.map((e) => (
                            <li key={`${e.field}-${e.code}`}>
                              <span className="font-semibold">{t(`fields.${e.field}`)}</span>: {rowErrorText(e.field, e.code)}
                            </li>
                          ))}
                        </ul>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              );
            })}
          </TableBody>
        </DataTable>
    </section>
  );
}

/** Package, sessions left and expiry as the file has them, one under the other. */
function CarriedOver({ row, bad }: { row: ImportRow; bad: (field: ImportColumn) => boolean }) {
  const t = useTranslations("import");
  if (!row.package && !row.sessions_left && !row.package_expires_on) return "–";
  const line = (field: ImportColumn) => cn("block text-meta", bad(field) ? "font-semibold text-primary" : "text-muted-foreground");
  return (
    <>
      <span className={cn("block", bad("package") && "font-semibold text-primary")}>{row.package || "–"}</span>
      {row.sessions_left ? <span className={line("sessions_left")}>{t("sessionsLeft", { count: row.sessions_left })}</span> : null}
      {row.package_expires_on ? (
        <span className={line("package_expires_on")}>{t("packageExpires", { date: row.package_expires_on })}</span>
      ) : null}
    </>
  );
}
