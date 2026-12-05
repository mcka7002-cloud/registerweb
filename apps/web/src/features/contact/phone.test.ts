import { describe, expect, it } from "vitest";
import { addedPhones, formatPhone, latestOwnChange, phoneDigits, phoneFieldErrors } from "./phone";

describe("phoneDigits / formatPhone", () => {
  it("keeps digits only", () => {
    expect(phoneDigits("081-234 5678")).toBe("0812345678");
    expect(phoneDigits("")).toBe("");
  });
  it("puts dashes in mobile and landline numbers", () => {
    expect(formatPhone("0812345678")).toBe("081-234-5678");
    expect(formatPhone("021234567")).toBe("02-123-4567");
    expect(formatPhone("081-234-5678")).toBe("081-234-5678");
  });
  it("leaves other lengths as typed", () => {
    expect(formatPhone("12345")).toBe("12345");
  });
});

describe("addedPhones", () => {
  it("lists the numbers that are new, in the new order", () => {
    expect(addedPhones(["0812345678"], ["0812345678", "0897654321"])).toEqual(["0897654321"]);
    expect(addedPhones(["0812345678"], ["0897654321", "0812345678", "021234567"])).toEqual(["0897654321", "021234567"]);
  });
  it("compares digits, so dashes are not a new number", () => {
    expect(addedPhones(["081-234-5678"], ["0812345678"])).toEqual([]);
  });
  it("is empty when a number was only removed or reordered", () => {
    expect(addedPhones(["0812345678", "0897654321"], ["0897654321"])).toEqual([]);
    expect(addedPhones(["0812345678", "0897654321"], ["0897654321", "0812345678"])).toEqual([]);
  });
});

describe("phoneFieldErrors", () => {
  it("puts an empty list on the first field", () => {
    expect([...phoneFieldErrors("PHONES_REQUIRED", ["", ""])]).toEqual([[0, "required"]]);
  });
  it("marks every number that is not 9 or 10 digits, not the empty ones", () => {
    expect([...phoneFieldErrors("BAD_PHONE", ["0812345678", "1234", "", "08123456789"])]).toEqual([
      [1, "bad"],
      [3, "bad"],
    ]);
  });
  it("marks the later copy of a repeated number", () => {
    expect([...phoneFieldErrors("DUPLICATE_PHONE", ["081-234-5678", "0897654321", "0812345678"])]).toEqual([[2, "duplicate"]]);
  });
  it("has no field for other codes", () => {
    expect(phoneFieldErrors("TOO_MANY_PHONES", ["1", "2", "3", "4"]).size).toBe(0);
    expect(phoneFieldErrors("UNKNOWN", ["0812345678"]).size).toBe(0);
  });
});

describe("latestOwnChange", () => {
  const changes = [
    { before: ["1"], after: ["2"], changed_by: "staff", changed_at: "2026-12-05T03:00:00Z" },
    { before: ["0"], after: ["1"], changed_by: "parent", changed_at: "2026-12-04T03:00:00Z" },
  ];
  it("finds the newest change by the guardian's account", () => {
    expect(latestOwnChange(changes, "parent")?.changed_at).toBe("2026-12-04T03:00:00Z");
  });
  it("is null without an account or a change by it", () => {
    expect(latestOwnChange(changes, null)).toBeNull();
    expect(latestOwnChange(changes, "someone")).toBeNull();
  });
});
