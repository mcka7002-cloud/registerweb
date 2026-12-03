import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reviewOrder, submitPurchase } from "./actions";

const { callRpc, putFile } = vi.hoisted(() => ({
  callRpc: vi.fn(async () => ({ ok: true, data: {} })),
  putFile: vi.fn(async () => {}),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireRole: async () => ({ id: "parent-1" }), STAFF_ROLES: [] }));
vi.mock("@/lib/rpc", () => ({ callRpc }));
vi.mock("@/lib/files/store", () => ({ putFile }));

const ID = "aaaaaaaa-0000-0000-0000-000000000001";

beforeEach(() => {
  vi.clearAllMocks();
  // 01:00 on 4 December in Bangkok, still 3 December for a server in UTC.
  vi.useFakeTimers({ now: new Date("2026-12-03T18:00:00Z") });
});
afterEach(() => vi.useRealTimers());

describe("submitPurchase", () => {
  const form = (transferredOn?: string) => {
    const f = new FormData();
    f.set("student_id", ID);
    f.set("template_id", ID);
    f.set("with_membership", "0");
    f.set("method", "promptpay");
    f.set("slip", new File(["x"], "slip.jpg", { type: "image/jpeg" }));
    if (transferredOn !== undefined) f.set("transferred_on", transferredOn);
    return f;
  };

  it("sends the day the parent picked; today is the day in Bangkok", async () => {
    expect((await submitPurchase(form("2026-12-04"))).ok).toBe(true);
    expect(callRpc).toHaveBeenCalledExactlyOnceWith(
      "request_package_purchase",
      expect.objectContaining({ p_transferred_on: "2026-12-04" }),
    );
  });

  it("refuses a missing, malformed, future or too old day before it stores the slip", async () => {
    for (const value of [undefined, "", "04/12/2569", "2026-12-05", "2026-11-03"]) {
      expect(await submitPurchase(form(value)), String(value)).toEqual({ ok: false, code: "BAD_TRANSFER_DATE" });
    }
    expect(putFile).not.toHaveBeenCalled();
    expect(callRpc).not.toHaveBeenCalled();
  });
});

describe("reviewOrder", () => {
  it("sends null when staff did not change the day, so the database keeps the parent's", async () => {
    await reviewOrder({ order_id: ID, approve: true });
    expect(callRpc).toHaveBeenCalledExactlyOnceWith("review_order", {
      p_order: ID,
      p_approve: true,
      p_reason: null,
      p_transferred_on: null,
    });
  });

  it("sends a corrected day, and never one with a rejection", async () => {
    await reviewOrder({ order_id: ID, approve: true, transferred_on: "2026-12-02" });
    expect(callRpc).toHaveBeenLastCalledWith("review_order", expect.objectContaining({ p_transferred_on: "2026-12-02" }));
    await reviewOrder({ order_id: ID, approve: false, reason: "ยอดไม่ตรง", transferred_on: "2026-12-02" });
    expect(callRpc).toHaveBeenLastCalledWith("review_order", expect.objectContaining({ p_approve: false, p_transferred_on: null }));
  });

  it("refuses a day that is not on the calendar", async () => {
    expect(await reviewOrder({ order_id: ID, approve: true, transferred_on: "2026-11-31" })).toEqual({ ok: false, code: "BAD_TRANSFER_DATE" });
    expect(callRpc).not.toHaveBeenCalled();
  });
});
