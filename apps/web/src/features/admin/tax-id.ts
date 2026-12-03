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

/** True when receipts of the branch print no usable tax id (missing, malformed or the sample). */
export function taxIdMissing(value: string | null | undefined): boolean {
  return (value ?? "").trim() === "" || taxIdProblem(value) !== null;
}
