import { describe, expect, it } from "vitest";
import type { CarryPackage } from "@/features/import/queries";
import { EMPTY_ROW, oldStudentRow } from "./old-student";

const eight: CarryPackage = { id: "p8", name: "8 ครั้ง / 30 วัน", class_types: ["basic"], sessions: 8, days: 30 };
const unlimited: CarryPackage = { id: "pu", name: "ไม่จำกัด / 30 วัน", class_types: ["basic"], sessions: null, days: 30 };
const packages = [eight, unlimited];
const form = { ...EMPTY_ROW, first_name: "ใบบัว", package: "p8", sessions_left: "3", package_expires_on: "2026-12-20" };

describe("oldStudentRow", () => {
  it("sends the stored name of the package", () => {
    expect(oldStudentRow(form, packages)).toEqual({ ...form, package: "8 ครั้ง / 30 วัน" });
  });

  it("leaves out the sessions of an unlimited package", () => {
    expect(oldStudentRow({ ...form, package: "pu" }, packages)).toMatchObject({
      package: "ไม่จำกัด / 30 วัน",
      sessions_left: "",
      package_expires_on: "2026-12-20",
    });
  });

  it("leaves out everything about the package when none is chosen, or the branch does not sell it", () => {
    const none = { package: "", sessions_left: "", package_expires_on: "" };
    expect(oldStudentRow({ ...form, package: "" }, packages)).toMatchObject(none);
    expect(oldStudentRow(form, [unlimited])).toMatchObject(none);
  });
});
