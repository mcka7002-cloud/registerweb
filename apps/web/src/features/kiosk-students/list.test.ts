import { describe, expect, it } from "vitest";
import { applyUrl, readList, stateOf, type KioskStudent } from "./list";

const base: KioskStudent = { id: "1", first_name: "ก", last_name: "ข", used: false, expires_at: "2026-12-20T00:00:00+07:00", token: "t" };
const before = Date.parse("2026-12-19T23:59:00+07:00");
const after = Date.parse("2026-12-20T00:00:00+07:00");

describe("kiosk old students", () => {
  it("is waiting until midnight, then expired", () => {
    expect(stateOf(base, before)).toBe("waiting");
    expect(stateOf(base, after)).toBe("expired");
  });
  it("shows a used entry as used even before midnight", () => {
    expect(stateOf({ ...base, used: true, token: null }, before)).toBe("used");
  });
  it("is expired without a token", () => {
    expect(stateOf({ ...base, token: null }, before)).toBe("expired");
  });
  it("refuses another answer", () => {
    expect(readList(null)).toBeNull();
    expect(readList({ enabled: true })).toBeNull();
    expect(readList({ enabled: false, items: [] })).toEqual({ enabled: false, items: [] });
  });
  it("builds the link for the QR", () => {
    expect(applyUrl("https://x.test", "abc")).toBe("https://x.test/apply/abc?openExternalBrowser=1");
  });
});
