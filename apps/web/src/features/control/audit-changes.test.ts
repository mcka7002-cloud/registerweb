import { describe, expect, it } from "vitest";
import { auditChanges } from "./audit-changes";

describe("auditChanges", () => {
  it("reads old and new values of an update", () => {
    expect(auditChanges({ changes: { price: [1800, 1900] } })).toEqual([{ field: "price", from: 1800, to: 1900, hidden: false }]);
  });

  it("knows a hidden column changed, without a value", () => {
    expect(auditChanges({ changes: { medical_notes: true } })).toEqual([
      { field: "medical_notes", from: null, to: null, hidden: true },
    ]);
  });

  it("reads the values of an added and of a deleted row", () => {
    expect(auditChanges({ new: { role: "teacher", branch_id: "b1" } })).toEqual([
      { field: "role", from: null, to: "teacher", hidden: false },
      { field: "branch_id", from: null, to: "b1", hidden: false },
    ]);
    expect(auditChanges({ old: { name: "วันแม่" }, key: "3" })).toEqual([{ field: "name", from: "วันแม่", to: null, hidden: false }]);
  });

  it("returns nothing for rows written before this round", () => {
    expect(auditChanges({ nickname: "ใหม่" })).toEqual([]);
    expect(auditChanges({ from: "2026-12-01", to: "2026-12-28", created: 8 })).toEqual([]);
    expect(auditChanges(null)).toEqual([]);
  });
});
