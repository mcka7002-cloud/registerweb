import { describe, expect, it } from "vitest";
import { joinRejectReason, splitRejectReason } from "./reject-reason";

describe("reject reason", () => {
  it("joins chips and a note with a colon, and splits them back", () => {
    const reason = joinRejectReason(["ยอดไม่ตรง", "สลิปไม่ชัด"], "  โอนมา 1,000.00 บาท ");
    expect(reason).toBe("ยอดไม่ตรง, สลิปไม่ชัด: โอนมา 1,000.00 บาท");
    expect(splitRejectReason(reason)).toEqual({ title: "ยอดไม่ตรง, สลิปไม่ชัด", detail: "โอนมา 1,000.00 บาท" });
  });

  it("keeps chips alone or a note alone as the title", () => {
    expect(joinRejectReason(["ยอดไม่ตรง"], "")).toBe("ยอดไม่ตรง");
    expect(joinRejectReason([], "บัญชีผิด")).toBe("บัญชีผิด");
    expect(splitRejectReason("ยอดไม่ตรง")).toEqual({ title: "ยอดไม่ตรง", detail: "" });
  });
});
