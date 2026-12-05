import { afterEach, describe, expect, it, vi } from "vitest";
import { isAdult } from "./age";

describe("isAdult", () => {
  afterEach(() => void vi.useRealTimers());

  it("starts on the 20th birthday, not the day before", () => {
    expect(isAdult("2006-12-05", "2026-12-05")).toBe(true);
    expect(isAdult("2006-12-06", "2026-12-05")).toBe(false);
  });

  it("agrees with the database for a birthday on 29 February", () => {
    expect(isAdult("2008-02-29", "2028-02-28")).toBe(false);
    expect(isAdult("2008-02-29", "2028-02-29")).toBe(true);
  });

  it("uses the Bangkok date: half past midnight there is still yesterday in UTC", () => {
    vi.useFakeTimers({ now: new Date("2026-12-04T17:30:00Z") });
    expect(isAdult("2006-12-05")).toBe(true);
  });

  it.each(["", null, undefined, "x", "0199-03-12", "0020-03-12", "2030-01-01"])("is false for %j, also while a year is being typed", (v) => {
    expect(isAdult(v, "2026-12-05")).toBe(false);
  });
});
