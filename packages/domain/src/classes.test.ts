import { describe, expect, it } from "vitest";
import { ageFits, ageOn, weekStart } from "./classes";

describe("weekStart", () => {
  it("จันทร์ถึงอาทิตย์อยู่สัปดาห์เดียวกัน", () => {
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
  });
  it("ข้ามเดือน ข้ามปี และก่อนปี 1970", () => {
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
    expect(weekStart("1969-12-31")).toBe("1969-12-29");
  });
});

describe("ageOn", () => {
  it("นับเต็มปีเมื่อถึงวันเกิด", () => {
    expect(ageOn("2017-12-05", "2026-12-04")).toBe(8);
    expect(ageOn("2017-12-05", "2026-12-05")).toBe(9);
  });
});

describe("ageFits", () => {
  it("ช่วงอายุรวมขอบทั้งสองข้าง และไม่จำกัดเมื่อเป็น null", () => {
    expect([3, 4, 8, 9].map((a) => ageFits(a, 4, 8))).toEqual([false, true, true, false]);
    expect([8, 9, 40].map((a) => ageFits(a, 9, null))).toEqual([false, true, true]);
    expect(ageFits(2, null, null)).toBe(true);
  });
});
