import { describe, expect, it } from "vitest";
import { summarizeTakings } from "./takings";

describe("summarizeTakings", () => {
  it("leaves cancelled receipts out of the total and counts them apart", () => {
    expect(
      summarizeTakings([
        { amount: 2800, method: "cash", voided: true },
        { amount: 1800.1, method: "cash", voided: false },
      ]),
    ).toMatchObject({ grandTotal: 1800.1, cancelledTotal: 2800, cancelledCount: 1 });
  });

  it("leaves cancelled receipts out of the sums per method too", () => {
    const { byMethod } = summarizeTakings([
      { amount: 2800, method: "cash", voided: true },
      { amount: 1800, method: "promptpay", voided: false },
      { amount: 500, method: "promptpay", voided: false },
    ]);
    expect(byMethod).toEqual([
      { method: "cash", total: 0 },
      { method: "transfer", total: 0 },
      { method: "promptpay", total: 2300 },
    ]);
  });

  it("adds in satang, so 0.1 + 0.2 is 0.3", () => {
    const sum = summarizeTakings([
      { amount: 0.1, method: "cash", voided: false },
      { amount: 0.2, method: "cash", voided: false },
      { amount: 0.1, method: "cash", voided: true },
      { amount: 0.2, method: "cash", voided: true },
    ]);
    expect(sum.grandTotal).toBe(0.3);
    expect(sum.cancelledTotal).toBe(0.3);
    expect(sum.byMethod[0]).toEqual({ method: "cash", total: 0.3 });
  });

  it("is all zero on a day without payments", () => {
    expect(summarizeTakings([])).toMatchObject({ grandTotal: 0, cancelledTotal: 0, cancelledCount: 0 });
  });
});
