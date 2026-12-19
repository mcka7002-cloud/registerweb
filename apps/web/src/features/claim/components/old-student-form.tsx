"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { addDays } from "@registerweb/domain";
import { DateField } from "@/components/ui/date-field";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BeltIcon } from "@/features/belts/belt";
import { useRowErrorText } from "@/features/import/components/use-import-error-text";
import type { CarryPackage } from "@/features/import/queries";
import { packageLabel } from "@/lib/class-label";
import type { RpcResult } from "@/lib/rpc";
import { errorKey, formatThaiDate } from "@/lib/utils";
import { addOldStudent, openClaim, type Claim, type OldStudentError } from "../actions";
import { EMPTY_ROW, OLD_STUDENT_FIELDS, oldStudentRow, type OldStudentField, type OldStudentRow } from "../old-student";
import type { BeltOption } from "../queries";
import { QrPanel } from "./qr-panel";

export interface OldStudentBranch {
  id: string;
  name: string;
  packages: CarryPackage[];
}

interface Created {
  studentId: string;
  code: string;
  name: string;
  branch: OldStudentBranch;
  claim: RpcResult<Claim>;
}

/** A select needs a value for "no package". */
const NO_PACKAGE = "none";
const GROUP = "gap-4 p-5 lg:p-6";
const GROUP_TITLE = "font-sans text-card-title font-semibold";

/** D10 → D10b: one old student with what is left from the old system, then the QR for the parent, then the next student. */
export function OldStudentFlow({ branches, belts, today }: { branches: OldStudentBranch[]; belts: BeltOption[]; today: string }) {
  const [branchId, setBranchId] = useState(branches.length === 1 ? branches[0].id : "");
  const [created, setCreated] = useState<Created | null>(null);
  /** One per form: the next student starts with empty fields, at the same branch. */
  const [round, setRound] = useState(0);

  if (created) {
    return (
      <CreatedView
        created={created}
        onRetry={(claim) => setCreated({ ...created, claim })}
        onNext={() => {
          setCreated(null);
          setRound(round + 1);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }
  return (
    <OldStudentForm
      key={round}
      branches={branches}
      belts={belts}
      today={today}
      branchId={branchId}
      setBranchId={setBranchId}
      focusName={round > 0}
      onCreated={setCreated}
    />
  );
}

function OldStudentForm({
  branches,
  belts,
  today,
  branchId,
  setBranchId,
  focusName,
  onCreated,
}: {
  branches: OldStudentBranch[];
  belts: BeltOption[];
  today: string;
  branchId: string;
  setBranchId: (id: string) => void;
  focusName: boolean;
  onCreated: (created: Created) => void;
}) {
  const t = useTranslations("claim.add");
  const tRoot = useTranslations();
  const rowErrorText = useRowErrorText();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<OldStudentRow>(EMPTY_ROW);
  const [errors, setErrors] = useState<Partial<Record<OldStudentField | "branch", string>>>({});
  const [pending, startTransition] = useTransition();

  const branch = branches.find((b) => b.id === branchId);
  const packages = branch?.packages ?? [];
  const chosen = packages.find((p) => p.id === form.package);

  useEffect(() => {
    if (focusName) formRef.current?.querySelector<HTMLElement>("#old-first_name")?.focus();
  }, [focusName]);

  function set(field: OldStudentField, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  const textFor = ({ field, code }: OldStudentError) =>
    t.has(`errors.${field}.${code}`) ? t(`errors.${field}.${code}`, { max: chosen?.sessions ?? 0 }) : rowErrorText(field, code);

  function showErrors(next: typeof errors) {
    setErrors(next);
    toast.error(t("invalid"));
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!branch) {
      showErrors({ branch: t("errors.branch") });
      return;
    }
    startTransition(async () => {
      let res: Awaited<ReturnType<typeof addOldStudent>>;
      try {
        res = await addOldStudent({ branchId: branch.id, row: oldStudentRow(form, packages) });
      } catch (err) {
        // No answer: the student may have been made all the same.
        console.error("[OldStudentForm]", err);
        toast.error(t("sendFailed"));
        return;
      }
      if (!res.ok) {
        toast.error(tRoot(errorKey(res.code)));
        return;
      }
      const { errors: wrong, created } = res.data;
      if (created) {
        toast.dismiss();
        onCreated({ ...created, name: `${form.first_name.trim()} ${form.last_name.trim()}`, branch });
        window.scrollTo({ top: 0 });
        return;
      }
      const next: typeof errors = {};
      for (const w of wrong) if (OLD_STUDENT_FIELDS.some((f) => f === w.field)) next[w.field as OldStudentField] ??= textFor(w);
      showErrors(next);
    });
  }

  /** What every control gets, so label, box and error belong together. */
  const control = (field: OldStudentField | "branch") => ({
    id: `old-${field}`,
    "aria-invalid": errors[field] ? (true as const) : undefined,
    "aria-describedby": errors[field] ? `old-${field}-error` : undefined,
  });
  const input = (field: OldStudentField) => ({
    ...control(field),
    value: form[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(field, e.target.value),
    autoComplete: "off",
  });
  const dateInput = (field: OldStudentField) => ({
    ...control(field),
    value: form[field],
    onValueChange: (value: string) => set(field, value),
  });
  const field = (name: OldStudentField | "branch") => ({ label: t(`fields.${name}`), htmlFor: `old-${name}`, error: errors[name] });

  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} desktopTitleOnly />
      <form ref={formRef} onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-6" noValidate>
        <Card className={GROUP}>
          <h2 className={GROUP_TITLE}>{t("student")}</h2>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field {...field("branch")} required>
              <Select
                value={branchId}
                onValueChange={(id) => {
                  setBranchId(id);
                  setErrors((e) => ({ ...e, branch: undefined, package: undefined }));
                }}
              >
                <SelectTrigger {...control("branch")} className="w-full">
                  <SelectValue placeholder={t("branchPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id} className="min-h-11">
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field {...field("birth_date")} required>
              <DateField {...dateInput("birth_date")} max={today} />
            </Field>
            <Field {...field("first_name")} required>
              <Input {...input("first_name")} maxLength={100} />
            </Field>
            <Field {...field("last_name")} required>
              <Input {...input("last_name")} maxLength={100} />
            </Field>
            <Field {...field("nickname")}>
              <Input {...input("nickname")} maxLength={50} />
            </Field>
            <Field {...field("belt")}>
              <Select value={form.belt} onValueChange={(v) => set("belt", v)}>
                <SelectTrigger {...control("belt")} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {belts.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)} className="min-h-11">
                      <BeltIcon rankId={b.id} className="h-4" />
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field {...field("exam_count")} hint={t("examHint")}>
              <Input {...input("exam_count")} inputMode="numeric" maxLength={3} />
            </Field>
            <Field {...field("membership_expires_on")} hint={t("membershipHint")}>
              <DateField {...dateInput("membership_expires_on")} />
            </Field>
          </div>
        </Card>

        <Card className={GROUP}>
          <div className="grid gap-1">
            <h2 className={GROUP_TITLE}>{t("carry")}</h2>
            <p className="text-meta text-muted-foreground">{t("carryHint")}</p>
          </div>
          <Field
            {...field("package")}
            hint={branch && packages.length === 0 ? t("noPackages", { branch: branch.name }) : chosen ? undefined : t("noPackageHint")}
          >
            <Select value={chosen?.id ?? NO_PACKAGE} onValueChange={(v) => set("package", v === NO_PACKAGE ? "" : v)} disabled={!branch}>
              <SelectTrigger {...control("package")} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_PACKAGE} className="min-h-11">
                  {branch ? t("noPackage") : t("branchFirst")}
                </SelectItem>
                {packages.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="min-h-11">
                    {packageLabel(tRoot, p)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {chosen ? (
            <div className="grid items-start gap-4 sm:grid-cols-2">
              {chosen.sessions !== null ? (
                <Field {...field("sessions_left")} required hint={t("leftHint", { count: chosen.sessions })}>
                  <Input {...input("sessions_left")} inputMode="numeric" maxLength={4} />
                </Field>
              ) : null}
              <Field
                {...field("package_expires_on")}
                hint={t(chosen.sessions === null ? "expiryHintUnlimited" : "expiryHint", {
                  date: formatThaiDate(addDays(today, chosen.days - 1)),
                })}
              >
                <DateField {...dateInput("package_expires_on")} min={today} max={addDays(today, chosen.days - 1)} />
              </Field>
            </div>
          ) : null}
        </Card>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? t("submitting") : t("submit")}
          </Button>
          <Button asChild variant="secondary" size="lg">
            <Link href="/staff/students">{tRoot("actions.cancel")}</Link>
          </Button>
        </div>
      </form>
    </>
  );
}

/** D10b. When only the QR failed, the student exists: say so and try the QR again. */
function CreatedView({
  created,
  onRetry,
  onNext,
}: {
  created: Created;
  onRetry: (claim: RpcResult<Claim>) => void;
  onNext: () => void;
}) {
  const t = useTranslations("claim.add");
  const tQr = useTranslations("claim.qr");
  const tRoot = useTranslations();
  const [pending, startTransition] = useTransition();
  const { claim, branch, studentId } = created;
  const next = (
    <>
      <Button type="button" variant="outline" size="lg" onClick={onNext}>
        {t("next")}
      </Button>
      <Button asChild size="lg">
        <Link href={`/staff/students/${studentId}`}>{t("toStudent")}</Link>
      </Button>
    </>
  );

  return (
    <>
      <PageHeader title={t("created", { name: created.name })} description={t("createdMeta", { code: created.code, branch: branch.name })} />
      <Card className={GROUP}>
        <h2 className={GROUP_TITLE}>{tQr("title")}</h2>
        {claim.ok ? (
          <QrPanel studentId={studentId} studentName={created.name} branch={branch} claim={claim.data} knownAccounts={[]} actions={next} />
        ) : (
          <div className="grid gap-4">
            <p role="alert" className="text-label font-semibold text-primary">
              {t("qrFailed", { reason: tRoot(errorKey(claim.code)) })}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={pending}
                onClick={() => startTransition(async () => onRetry(await openClaim(studentId)))}
              >
                {tQr("retry")}
              </Button>
              {next}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
