import { describe, expect, it } from "vitest";
import { formatThaiDateTimeText } from "./utils";

describe("formatThaiDateTimeText", () => {
  it("เวลาไทยในประโยค ลงท้ายด้วย น.", () => {
    expect(formatThaiDateTimeText("2026-11-15T14:43:00Z")).toBe("15 พ.ย. 2569 เวลา 21:43 น.");
  });

  it("ข้ามวันตามเวลาไทย และชั่วโมงเป็น 00 ไม่ใช่ 24", () => {
    expect(formatThaiDateTimeText("2026-11-15T17:05:00Z")).toBe("16 พ.ย. 2569 เวลา 00:05 น.");
  });
});
