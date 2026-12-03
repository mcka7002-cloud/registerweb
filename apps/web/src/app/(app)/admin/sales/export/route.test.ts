import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { requireRole, listSales, listBranchOptions } = vi.hoisted(() => ({
  requireRole: vi.fn(async () => ({})),
  listSales: vi.fn(async () => [] as unknown[]),
  listBranchOptions: vi.fn(async () => [{ id: "11111111-0000-0000-0000-000000000001", code: "BKK", name: "สาขาหลัก" }]),
}));
vi.mock("@/lib/auth", () => ({ requireRole }));
vi.mock("@/features/accounting/queries", () => ({ listSales }));
vi.mock("@/features/admin/queries", () => ({ listBranchOptions }));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = {
    accounting: (await import("../../../../../../messages/th/accounting.json")).default,
    cashier: (await import("../../../../../../messages/th/cashier.json")).default,
  };
  return { getTranslations: async (namespace: "accounting" | "cashier") => createTranslator({ locale: "th", messages, namespace }) };
});

const BRANCH = "11111111-0000-0000-0000-000000000001";
const get = (query: string) => GET(new NextRequest(`http://app.test/admin/sales/export${query}`));

describe("GET /admin/sales/export", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends a CSV file that no cache keeps, and logs it", async () => {
    const res = await get(`?month=2026-11&branch=${BRANCH}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="sales-BKK-2026-11.csv"');
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(new Uint8Array(await res.arrayBuffer()).slice(0, 3)).toEqual(new Uint8Array([0xef, 0xbb, 0xbf]));
    expect(requireRole).toHaveBeenCalledExactlyOnceWith("admin");
    expect(listSales).toHaveBeenCalledExactlyOnceWith("2026-11", BRANCH, true);
  });

  it("takes all branches without a branch", async () => {
    const res = await get("?month=2026-11");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="sales-all-2026-11.csv"');
    expect(listSales).toHaveBeenCalledExactlyOnceWith("2026-11", null, true);
  });

  it("answers 400 to a bad month or branch, and reads nothing", async () => {
    for (const query of ["", "?month=2026-13", "?month=2569-11", "?month=2026-11&branch=x", "?month=2026-11&branch=11111111-0000-0000-0000-000000000009"]) {
      expect((await get(query)).status, query).toBe(400);
    }
    expect(listSales).not.toHaveBeenCalled();
  });

  it("refuses before it reads the address when the role is wrong", async () => {
    requireRole.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
    await expect(get("?month=2026-11")).rejects.toThrow("NEXT_REDIRECT");
    expect(listSales).not.toHaveBeenCalled();
  });

  it("answers 500 and no file when the read fails", async () => {
    listSales.mockRejectedValueOnce(new Error("sales_month"));
    const res = await get("?month=2026-11");
    expect(res.status).toBe(500);
    expect(res.headers.get("content-disposition")).toBeNull();
  });
});
