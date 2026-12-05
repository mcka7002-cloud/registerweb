/** Digits only: what `update_my_phones` keeps of a typed number. */
export function phoneDigits(p: string): string {
  return p.replace(/\D/g, "");
}

/** "0812345678" → "081-234-5678", "021234567" → "02-123-4567"; anything else as given. Display only. */
export function formatPhone(p: string): string {
  const d = phoneDigits(p);
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  if (d.length === 9) return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
  return p;
}

/** Numbers in `after` that were not in `before` (compared as digits), in the order of `after`. */
export function addedPhones(before: readonly string[], after: readonly string[]): string[] {
  const old = new Set(before.map(phoneDigits));
  return after.filter((p) => !old.has(phoneDigits(p)));
}

export type PhoneProblem = "required" | "bad" | "duplicate";

/**
 * Where M10 shows a refusal of `update_my_phones` (the database decides; this only picks the field): index of the field →
 * problem. An empty map means the code has no field, and the form shows the common text above the button.
 */
export function phoneFieldErrors(code: string, values: readonly string[]): Map<number, PhoneProblem> {
  const out = new Map<number, PhoneProblem>();
  const digits = values.map(phoneDigits);
  if (code === "PHONES_REQUIRED") out.set(0, "required");
  if (code === "BAD_PHONE") {
    digits.forEach((d, n) => {
      if (d !== "" && (d.length < 9 || d.length > 10)) out.set(n, "bad");
    });
  }
  if (code === "DUPLICATE_PHONE") {
    digits.forEach((d, n) => {
      if (d !== "" && digits.indexOf(d) < n) out.set(n, "duplicate");
    });
  }
  return out;
}

export interface PhoneChange {
  before: string[];
  after: string[];
  changed_by: string;
  changed_at: string;
}

/** The newest change made by the guardian's own account (`changes` newest first), or null. */
export function latestOwnChange<T extends PhoneChange>(changes: readonly T[], accountId: string | null): T | null {
  if (!accountId) return null;
  return changes.find((c) => c.changed_by === accountId) ?? null;
}
