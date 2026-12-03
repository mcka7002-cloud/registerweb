import { computeVat, type VatBreakdown, type VatSettings } from "@registerweb/domain";

/** Display helpers for the 3-step parent purchase (M3–M5). Nothing here decides a price: the database does. */

export type PurchaseStep = 1 | 2 | 3;
export type PurchaseMethod = "promptpay" | "transfer";

export interface PurchaseState {
  step: PurchaseStep;
  templateId: string;
  renew: boolean;
  method: PurchaseMethod;
}

type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Reads `?step=&package=&renew=&method=` into a state the page can trust. A step after 1 needs a package that is
 * still on sale; otherwise the parent starts again at step 1. The method falls back to the first one on offer.
 */
export function parsePurchaseState(
  params: Params,
  templateIds: string[],
  methods: PurchaseMethod[],
  /** package to preselect on a fresh visit (the student's usual one) */
  preferredTemplateId: string | null = null,
): PurchaseState {
  const rawTemplate = first(params.package);
  const templateId = rawTemplate && templateIds.includes(rawTemplate) ? rawTemplate : null;
  const rawStep = Number(first(params.step));
  const step: PurchaseStep = templateId && (rawStep === 2 || rawStep === 3) ? rawStep : 1;
  const rawMethod = first(params.method);
  const method = methods.find((m) => m === rawMethod) ?? methods[0] ?? "transfer";
  return {
    step,
    templateId:
      templateId ??
      (preferredTemplateId && templateIds.includes(preferredTemplateId) ? preferredTemplateId : null) ??
      templateIds[0] ??
      "",
    renew: first(params.renew) === "1",
    method,
  };
}

/** Query string for a step (`?step=2&package=…&renew=1&method=promptpay`). */
export function purchaseQuery(s: PurchaseState): string {
  const q = new URLSearchParams({ step: String(s.step), package: s.templateId, renew: s.renew ? "1" : "0", method: s.method });
  return `?${q.toString()}`;
}

export interface SummaryLine {
  label: string;
  amount: number;
}

/**
 * "รายการที่ส่ง" rows: each item at its amount before VAT, so items + VAT = total (M5). With prices that include
 * VAT the last item absorbs the satang left over from rounding, so the rows always add up to the preview.
 */
export function summaryLines(items: SummaryLine[], vat: VatSettings, preview: VatBreakdown): SummaryLine[] {
  if (!vat.enabled || !vat.inclusive || items.length === 0) return items;
  const nets = items.map((i) => computeVat(i.amount, vat).net);
  const others = nets.slice(0, -1).reduce((sum, n) => sum + Math.round(n * 100), 0);
  nets[nets.length - 1] = (Math.round(preview.net * 100) - others) / 100;
  return items.map((i, n) => ({ label: i.label, amount: nets[n] }));
}

/** First account-number-looking run in a free-text bank account ("ธนาคารตัวอย่าง 000-0-00000-0" → "000-0-00000-0"). */
export function accountNumberIn(text: string): string | null {
  const match = text.match(/\d[\d -]{6,}\d/);
  return match ? match[0].trim() : null;
}

/** "2,500" for whole baht, "2,500.50" otherwise (package prices in step 1). */
export function formatPrice(amount: number): string {
  const whole = Number.isInteger(amount);
  return new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** File size in MB with one decimal ("1.2"). */
export function megabytes(bytes: number): string {
  return (Math.max(bytes, 0.1 * 1024 * 1024) / (1024 * 1024)).toFixed(1);
}
