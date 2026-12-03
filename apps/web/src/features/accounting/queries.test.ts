import { beforeEach, describe, expect, it, vi } from "vitest";
import { listSales } from "./queries";

const { rpc, reportError } = vi.hoisted(() => ({ rpc: vi.fn(), reportError: vi.fn(async () => {}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("@/lib/report-error", () => ({ reportError }));

/** A database with `total` receipts that, like the API, hands out at most 1,000 rows a call. */
function database(total: number) {
  const all = Array.from({ length: total }, (_, i) => ({ doc_no: `RC-${i}` }));
  rpc.mockImplementation(() => {
    const call = {
      order: () => call,
      range: async (from: number, to: number) => ({ data: all.slice(from, Math.min(to + 1, from + 1000)), error: null }),
    };
    return call;
  });
}

describe("listSales", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("asks for the month, for all branches without one", async () => {
    database(2);
    expect(await listSales("2026-11", null, false)).toHaveLength(2);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("sales_month", { p_month: "2026-11-01", p_branch: null, p_log: false });
  });

  it("reads on past the row limit of the API and logs the download once", async () => {
    database(1500);
    const rows = await listSales("2026-11", "b1", true);
    expect(new Set(rows.map((r) => r.doc_no)).size).toBe(1500);
    expect(rpc.mock.calls.map(([, args]) => args.p_log).filter(Boolean)).toHaveLength(1);
    expect(rpc.mock.calls[0][1].p_log).toBe(true);
  });

  it("throws when the read fails: an empty month must mean no sales", async () => {
    const call = { order: () => call, range: async () => ({ data: null, error: { message: "boom", code: "57014" } }) };
    rpc.mockReturnValue(call);
    await expect(listSales("2026-11", null, true)).rejects.toThrow("sales_month");
    expect(reportError).toHaveBeenCalledExactlyOnceWith("rpc:sales_month", "57014");
  });
});
