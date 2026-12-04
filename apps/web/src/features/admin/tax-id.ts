/**
 * Form check for a Thai tax id on the branch page (D7): 13 digits, dashes and spaces allowed. A run of zeros
 * ("0-0000-00000-00-0") is the sample from the mock-ups, not a real number. Empty is allowed (not filled in yet).
 */
export type TaxIdProblem = "invalid" | "sample";

export function taxIdProblem(value: string | null | undefined): TaxIdProblem | null {
  const raw = (value ?? "").trim();
  if (raw === "") return null;
  const digits = raw.replace(/[\s-]/g, "");
  if (!/^\d{13}$/.test(digits)) return "invalid";
  if (/^0+$/.test(digits)) return "sample";
  return null;
}

/** Form check for the Revenue Department's branch code: 5 digits, 00000 = head office. Empty is allowed. */
export function taxBranchCodeProblem(value: string | null | undefined): "invalid" | null {
  const code = (value ?? "").trim();
  return code === "" || /^\d{5}$/.test(code) ? null : "invalid";
}

/** True when receipts of the branch print no usable tax id (missing, malformed or the sample). */
export function taxIdMissing(value: string | null | undefined): boolean {
  return (value ?? "").trim() === "" || taxIdProblem(value) !== null;
}

/** Seller details the receipts of a branch do not print yet, in the order of the form. The name and code only matter with VAT. */
export function missingOnReceipt(branch: {
  vat_enabled: boolean;
  legal_name: string | null;
  tax_id: string | null;
  tax_branch_code: string | null;
}): ("legal_name" | "tax_id" | "tax_branch_code")[] {
  return [
    ...(branch.vat_enabled && !branch.legal_name?.trim() ? (["legal_name"] as const) : []),
    ...(taxIdMissing(branch.tax_id) ? (["tax_id"] as const) : []),
    ...(branch.vat_enabled && !branch.tax_branch_code?.trim() ? (["tax_branch_code"] as const) : []),
  ];
}
