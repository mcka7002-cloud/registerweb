import { beforeEach, describe, expect, it, vi } from "vitest";
import { callRpc } from "./rpc";

const { rpc, reportError } = vi.hoisted(() => ({ rpc: vi.fn(), reportError: vi.fn(async () => {}) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("@/lib/report-error", () => ({ reportError }));

describe("callRpc", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("does not report a rule violation", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "NOT_PENDING" } });
    expect(await callRpc("review_order", {})).toEqual({ ok: false, code: "NOT_PENDING" });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("reports an unexpected database error by function name and SQL state, without its message", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'null value in column "x"', code: "23502" } });
    expect(await callRpc("review_order", { p_note: "secret" })).toEqual({ ok: false, code: "UNKNOWN" });
    expect(reportError).toHaveBeenCalledExactlyOnceWith("rpc:review_order", "23502");
  });

  it("reports a call that throws", async () => {
    rpc.mockRejectedValue(new Error("offline"));
    expect(await callRpc("review_order", {})).toEqual({ ok: false, code: "UNKNOWN" });
    expect(reportError).toHaveBeenCalledExactlyOnceWith("rpc:review_order", "THREW");
  });
});
