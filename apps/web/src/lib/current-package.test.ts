import { describe, expect, it } from "vitest";
import { currentPackage } from "./current-package";

const pkg = (id: string, remaining: number | null, starts_on: string | null, created_at: string) => ({ id, remaining, starts_on, created_at });

describe("currentPackage", () => {
  it("keeps showing the old package after an early renewal", () => {
    expect(currentPackage([pkg("new", 8, null, "2026-12-05"), pkg("old", 2, "2026-11-20", "2026-11-18")])?.id).toBe("old");
  });
  it("moves on when the old one is used up", () => {
    expect(currentPackage([pkg("new", 8, null, "2026-12-05"), pkg("old", 0, "2026-11-20", "2026-11-18")])?.id).toBe("new");
  });
  it("takes the older of two that have not started, and an unlimited one counts as usable", () => {
    expect(currentPackage([pkg("b", 4, null, "2026-12-05"), pkg("a", null, null, "2026-12-01")])?.id).toBe("a");
    expect(currentPackage([])).toBeNull();
  });
});
