"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { sellerLines } from "@/features/control/seller";
import { cn } from "@/lib/utils";
import { saveBranch } from "../actions";
import type { BranchRow } from "../queries";
import { taxBranchCodeProblem, taxIdProblem } from "../tax-id";
import { useRunAction } from "../use-run-action";
import { CheckboxField } from "./checkbox-field";

const EMPTY: BranchRow = {
  id: "",
  code: "",
  name: "",
  address: "",
  tax_id: "",
  legal_name: "",
  tax_branch_code: "",
  vat_enabled: false,
  vat_inclusive: true,
  vat_rate: 7,
  promptpay_id: "",
  bank_account: "",
  old_student_kiosk_enabled: false,
};

/**
 * Branch details used on receipts (Figma D7, D7b): legal name, branch name, tax id, Revenue Department branch code, address
 * and code, VAT and online payment settings, with a live preview of the receipt header. Saves through `saveBranch`; details
 * may stay empty. Without `branch` it creates one.
 */
export function BranchForm({
  branch,
  savedAt,
  lastEdit,
}: {
  branch?: BranchRow;
  /** Day the settings were last saved; shown when the history has no change of this branch. */
  savedAt?: string | null;
  lastEdit?: { by: string | null; date: string; historyHref: string } | null;
}) {
  const t = useTranslations("admin.branches");
  const tr = useTranslations("receipt");
  const tc = useTranslations();
  const router = useRouter();
  const [form, setForm] = useState<BranchRow>(branch ?? EMPTY);
  const { pending, run } = useRunAction();
  const set = <K extends keyof BranchRow>(key: K, value: BranchRow[K]) => setForm((f) => ({ ...f, [key]: value }));

  const problem = taxIdProblem(form.tax_id);
  const taxIdError = problem === "invalid" ? t("taxIdInvalid") : problem === "sample" ? t("taxIdSample") : undefined;
  const branchCodeError = taxBranchCodeProblem(form.tax_branch_code) ? t("taxBranchCodeInvalid") : undefined;
  const invalid = !!problem || !!branchCodeError;
  const preview = sellerLines({
    seller_name: form.legal_name,
    seller_branch: form.name,
    seller_branch_code: branchCodeError ? null : form.tax_branch_code,
    seller_address: form.address,
    seller_tax_id: form.tax_id,
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (invalid) return;
    run(
      () =>
        saveBranch({
          id: form.id || null,
          code: form.code,
          name: form.name,
          address: form.address ?? "",
          tax_id: form.tax_id ?? "",
          legal_name: form.legal_name ?? "",
          tax_branch_code: form.tax_branch_code ?? "",
          vat_enabled: form.vat_enabled,
          vat_inclusive: form.vat_inclusive,
          vat_rate: Number(form.vat_rate),
          promptpay_id: form.promptpay_id ?? "",
          bank_account: form.bank_account ?? "",
          old_student_kiosk_enabled: form.old_student_kiosk_enabled,
        }),
      (data) => {
        toast.success(tc("status.saved"));
        if (!form.id) router.replace(`/admin/branches/${data.id}`);
        else router.refresh();
      },
    );
  }

  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
      <form onSubmit={submit} className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-2xl border bg-card px-5 py-6 sm:px-7">
        <h2 className="text-[1.375rem] leading-[1.35]">{branch?.name || t("newCard")}</h2>
        <Field label={t("legalName")} htmlFor="b-legal-name">
          <Input
            id="b-legal-name"
            placeholder={t("legalNamePlaceholder")}
            value={form.legal_name ?? ""}
            onChange={(e) => set("legal_name", e.target.value)}
          />
        </Field>
        <Field label={t("name")} htmlFor="b-name" hint={t("nameHint")}>
          <Input id="b-name" required value={form.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label={t("taxIdField")} htmlFor="b-tax" error={taxIdError}>
          <Input
            id="b-tax"
            inputMode="numeric"
            placeholder={t("taxIdPlaceholder")}
            aria-invalid={taxIdError ? true : undefined}
            aria-describedby={taxIdError ? "b-tax-error" : undefined}
            value={form.tax_id ?? ""}
            onChange={(e) => set("tax_id", e.target.value)}
          />
        </Field>
        <Field label={t("taxBranchCode")} htmlFor="b-tax-branch" hint={t("taxBranchCodeHint")} error={branchCodeError}>
          <Input
            id="b-tax-branch"
            inputMode="numeric"
            placeholder={t("taxBranchCodePlaceholder")}
            aria-invalid={branchCodeError ? true : undefined}
            aria-describedby={branchCodeError ? "b-tax-branch-error" : "b-tax-branch-hint"}
            value={form.tax_branch_code ?? ""}
            onChange={(e) => set("tax_branch_code", e.target.value)}
          />
        </Field>
        <Field label={t("address")} htmlFor="b-address">
          <Input
            id="b-address"
            placeholder={t("addressPlaceholder")}
            value={form.address ?? ""}
            onChange={(e) => set("address", e.target.value)}
          />
        </Field>
        <Field label={t("code")} htmlFor="b-code" hint={t("codeHint")} className="sm:max-w-60">
          <Input id="b-code" required maxLength={10} value={form.code} onChange={(e) => set("code", e.target.value)} />
        </Field>

        <fieldset className="mt-2 grid gap-2 border-t pt-5">
          <legend className="float-left mb-1 w-full text-meta font-semibold">{t("vatSection")}</legend>
          <CheckboxField id="b-vat" label={t("vatEnabled")} checked={form.vat_enabled} onChange={(v) => set("vat_enabled", v)} />
          <CheckboxField
            id="b-vat-inc"
            label={t("vatInclusive")}
            checked={form.vat_inclusive}
            disabled={!form.vat_enabled}
            onChange={(v) => set("vat_inclusive", v)}
          />
          <Field label={t("vatRate")} htmlFor="b-vat-rate" className="sm:max-w-60">
            <Input
              id="b-vat-rate"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="0.01"
              disabled={!form.vat_enabled}
              value={form.vat_rate}
              onChange={(e) => set("vat_rate", Number(e.target.value))}
            />
          </Field>
        </fieldset>

        <fieldset className="mt-2 grid gap-3.5 border-t pt-5">
          <legend className="float-left mb-1 w-full text-meta font-semibold">{t("payment")}</legend>
          <Field label={t("promptpayId")} htmlFor="b-promptpay" hint={t("promptpayHint")}>
            <Input
              id="b-promptpay"
              inputMode="numeric"
              value={form.promptpay_id ?? ""}
              onChange={(e) => set("promptpay_id", e.target.value)}
            />
          </Field>
          <Field label={t("bankAccount")} htmlFor="b-bank">
            <Input
              id="b-bank"
              placeholder={t("bankAccountPlaceholder")}
              value={form.bank_account ?? ""}
              onChange={(e) => set("bank_account", e.target.value)}
            />
          </Field>
        </fieldset>

        <fieldset className="mt-2 grid gap-2 border-t pt-5">
          <legend className="float-left mb-1 w-full text-meta font-semibold">{t("kioskSection")}</legend>
          <CheckboxField
            id="b-kiosk-old"
            label={t("kioskOldStudent")}
            checked={form.old_student_kiosk_enabled}
            onChange={(v) => set("old_student_kiosk_enabled", v)}
          />
          <p className="text-meta text-muted-foreground">{t("kioskOldStudentHint")}</p>
        </fieldset>

        <div className="mt-2 flex flex-wrap items-center gap-3">
          {lastEdit ? (
            <p className="text-meta text-muted-foreground">
              {t("editedBy", { name: lastEdit.by ?? t("unknownUser"), date: lastEdit.date })}
              {" · "}
              <Link href={lastEdit.historyHref} className="inline-block underline underline-offset-4 hover:text-foreground">
                {t("history")}
              </Link>
            </p>
          ) : savedAt ? (
            <p className="text-meta text-muted-foreground">{t("savedAt", { date: savedAt })}</p>
          ) : null}
          <Button type="submit" size="lg" disabled={pending || invalid}>
            {tc("actions.save")}
          </Button>
        </div>
      </form>

      <aside className="flex w-full flex-col gap-1.5 rounded-2xl border bg-card p-6 xl:w-[360px] xl:shrink-0">
        <p className="text-meta font-semibold text-muted-foreground">{t("preview")}</p>
        <p className="font-heading text-[1.0625rem] leading-[1.35]">{form.vat_enabled ? tr("titleVat") : tr("title")}</p>
        <p className="text-meta">{preview.name ?? t("previewLegalName", { name: t("dash") })}</p>
        <p className="text-meta">{tr("sellerName", { branch: preview.branch ?? t("dash") })}</p>
        <p className="text-meta text-muted-foreground">
          {preview.branchKind === "head"
            ? tr("headOffice")
            : preview.branchCode
              ? tr("branchNo", { code: preview.branchCode })
              : t("previewOffice", { code: t("dash") })}
        </p>
        <p className={cn("text-meta", !preview.taxId || problem ? "text-primary" : "text-muted-foreground")}>
          {t("previewTaxId", { taxId: preview.taxId ?? t("dash") })}
        </p>
        <p className="text-meta text-muted-foreground">{t("previewAddress", { address: preview.address ?? t("dash") })}</p>
      </aside>
    </div>
  );
}
