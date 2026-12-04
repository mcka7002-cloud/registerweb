import type { PaymentMethod } from "./queries";

export interface TakingsSummary {
  byMethod: { method: PaymentMethod; total: number }[];
  grandTotal: number;
  cancelledTotal: number;
  cancelledCount: number;
}

const METHODS: PaymentMethod[] = ["cash", "transfer", "promptpay", "slip"];

/** Adds money in satang, so many small amounts never end in 0.30000000000000004. */
export function sumBaht(amounts: number[]): number {
  return amounts.reduce((sum, a) => sum + Math.round(a * 100), 0) / 100;
}

/** Day totals of payments. A payment whose receipt is cancelled (`voided`) counts only in the two cancelled numbers. */
export function summarizeTakings(rows: { amount: number; method: PaymentMethod; voided: boolean }[]): TakingsSummary {
  const kept = rows.filter((r) => !r.voided);
  const cancelled = rows.filter((r) => r.voided);
  return {
    byMethod: METHODS.filter((m) => m !== "slip" || kept.some((r) => r.method === m)).map((method) => ({
      method,
      total: sumBaht(kept.filter((r) => r.method === method).map((r) => r.amount)),
    })),
    grandTotal: sumBaht(kept.map((r) => r.amount)),
    cancelledTotal: sumBaht(cancelled.map((r) => r.amount)),
    cancelledCount: cancelled.length,
  };
}
