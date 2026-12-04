import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import common from "../../messages/th/common.json";
import { ageGroupText, classTypesText, packageLabel, sessionKind, type Translate } from "./class-label";

const t = createTranslator({ locale: "th", messages: common }) as unknown as Translate;

describe("class labels", () => {
  it("names the class types in one order", () => {
    expect(classTypesText(t, ["athletes", "basic"])).toBe("เบสิค + นักกีฬา");
    expect(classTypesText(t, ["run"])).toBe("วิ่งเช้า");
  });
  it("names every age group", () => {
    expect([ageGroupText(t, 4, 8), ageGroupText(t, 9, null), ageGroupText(t, null, 6), ageGroupText(t, null, null)]).toEqual([
      "4–8 ปี",
      "9 ปีขึ้นไป",
      "ไม่เกิน 6 ปี",
      "ทุกวัย",
    ]);
  });
  it("leaves the age out of a class for everyone", () => {
    expect(sessionKind(t, { class_type: "basic", age_min: 4, age_max: 8 })).toBe("เบสิค · 4–8 ปี");
    expect(sessionKind(t, { class_type: "athletes", age_min: null, age_max: null })).toBe("นักกีฬา");
  });
  it("names a package by type, sessions and days", () => {
    expect(packageLabel(t, { class_types: ["basic"], sessions: 8, days: 30 })).toBe("แพ็กเกจเบสิค 8 ครั้ง / 30 วัน");
    expect(packageLabel(t, { class_types: ["basic", "athletes"], sessions: null, days: 30 })).toBe(
      "แพ็กเกจเบสิค + นักกีฬา ไม่จำกัดครั้ง / 30 วัน",
    );
  });
});
