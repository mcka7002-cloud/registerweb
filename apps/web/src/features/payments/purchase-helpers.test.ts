import { describe, expect, it } from "vitest";
import { computeVat } from "@registerweb/domain";
import { accountNumberIn, formatPrice, megabytes, parsePurchaseState, purchaseQuery, summaryLines } from "./purchase-helpers";

const A = "aaaaaaaa-0000-0000-0000-000000000001";
const B = "aaaaaaaa-0000-0000-0000-000000000002";

describe("parsePurchaseState", () => {
  it("starts at step 1 with the first package and method when the URL is empty", () => {
    expect(parsePurchaseState({}, [A, B], ["promptpay", "transfer"])).toEqual({
      step: 1,
      templateId: A,
      renew: false,
      method: "promptpay",
    });
  });

  it("keeps a later step only with a package that is on sale", () => {
    expect(parsePurchaseState({ step: "3", package: B, renew: "1", method: "transfer" }, [A, B], ["promptpay", "transfer"])).toEqual({
      step: 3,
      templateId: B,
      renew: true,
      method: "transfer",
    });
    expect(parsePurchaseState({ step: "2", package: "gone" }, [A, B], ["transfer"]).step).toBe(1);
    expect(parsePurchaseState({ step: "9", package: A }, [A], ["transfer"]).step).toBe(1);
  });

  it("preselects the student's usual package on a fresh visit", () => {
    expect(parsePurchaseState({}, [A, B], ["transfer"], B).templateId).toBe(B);
    expect(parsePurchaseState({}, [A, B], ["transfer"], "gone").templateId).toBe(A);
    expect(parsePurchaseState({ step: "2", package: A }, [A, B], ["transfer"], B).templateId).toBe(A);
  });

  it("ignores a method the branch does not offer", () => {
    expect(parsePurchaseState({ step: "2", package: A, method: "promptpay" }, [A], ["transfer"]).method).toBe("transfer");
  });

  it("round-trips through the query string", () => {
    const s = { step: 2, templateId: A, renew: true, method: "promptpay" } as const;
    const params = Object.fromEntries(new URLSearchParams(purchaseQuery(s).slice(1)));
    expect(parsePurchaseState(params, [A], ["promptpay", "transfer"])).toEqual(s);
  });
});

describe("summaryLines", () => {
  const inclusive = { enabled: true, inclusive: true, rate: 7 };
  const exclusive = { enabled: true, inclusive: false, rate: 7 };

  it("shows a single VAT-inclusive item before VAT (Figma M5: 2,336.45 + 163.55 = 2,500.00)", () => {
    const preview = computeVat(2500, inclusive);
    const lines = summaryLines([{ label: "แพ็กเกจ", amount: 2500 }], inclusive, preview);
    expect(lines).toEqual([{ label: "แพ็กเกจ", amount: 2336.45 }]);
    expect(lines[0].amount + preview.vat).toBeCloseTo(preview.total, 2);
  });

  it("makes several items plus VAT add up to the total", () => {
    const preview = computeVat(2500 + 800, inclusive);
    const lines = summaryLines(
      [
        { label: "แพ็กเกจ", amount: 2500 },
        { label: "สมาชิก", amount: 800 },
      ],
      inclusive,
      preview,
    );
    const sum = lines.reduce((s, l) => s + Math.round(l.amount * 100), 0) + Math.round(preview.vat * 100);
    expect(sum).toBe(Math.round(preview.total * 100));
  });

  it("leaves prices that exclude VAT as they are", () => {
    const items = [{ label: "แพ็กเกจ", amount: 2500 }];
    expect(summaryLines(items, exclusive, computeVat(2500, exclusive))).toEqual(items);
  });
});

describe("small formatters", () => {
  it("finds the account number in free text", () => {
    expect(accountNumberIn("บัญชีเดโม (ไม่ใช่บัญชีจริง) ธนาคารตัวอย่าง 000-0-00000-0")).toBe("000-0-00000-0");
    expect(accountNumberIn("ธนาคาร ก\n123 4567 890")).toBe("123 4567 890");
    expect(accountNumberIn("ไม่มีเลข")).toBeNull();
  });

  it("formats prices and sizes", () => {
    expect(formatPrice(2500)).toBe("2,500");
    expect(formatPrice(2500.5)).toBe("2,500.50");
    expect(megabytes(1.2 * 1024 * 1024)).toBe("1.2");
    expect(megabytes(10)).toBe("0.1");
  });
});
