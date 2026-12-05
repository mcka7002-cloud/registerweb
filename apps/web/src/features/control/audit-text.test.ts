import { readFileSync } from "node:fs";
import path from "node:path";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import admin from "../../../messages/th/admin.json";
import common from "../../../messages/th/common.json";
import control from "../../../messages/th/control.json";
import { AUDIT_ACTIONS, AUDIT_COLUMNS, AUDIT_TABLES } from "./audit";
import { actionText, changeParts, factText, subjectText, type Translate } from "./audit-text";

const t = createTranslator({ locale: "th", messages: { ...common, control, admin } }) as unknown as Translate;
const names = new Map([
  ["b1", "สาขาหลัก"],
  ["p1", "ครูเอ ทดสอบ"],
]);
const text = (entity: string, data: Record<string, unknown>) =>
  changeParts(t, entity, data, names)
    .map((p) => (p.label ? `${p.label}: ${p.text}` : p.text))
    .join(" · ");

describe("changeParts", () => {
  it("shows money with the unit once", () => {
    expect(text("package_templates", { changes: { price: [1800, 1900] } })).toBe("ราคา: 1,800.00 → 1,900.00 บาท");
  });

  it("shows roles, branches and people by their Thai name", () => {
    expect(text("profiles", { changes: { role: ["teacher", "branch_manager"], full_name: true } })).toBe(
      "สิทธิ์: ครู → ผู้จัดการสาขา · แก้ไขชื่อ",
    );
    expect(text("profile_branches", { new: { profile_id: "p1", branch_id: "b1" } })).toBe("ผู้ใช้: ครูเอ ทดสอบ · สาขา: สาขาหลัก");
    expect(text("package_templates", { changes: { branch_id: [null, "b1"] } })).toBe("ใช้กับ: ทุกสาขา → สาขาหลัก");
  });

  it("never shows an id it cannot name", () => {
    expect(text("profile_branches", { old: { profile_id: "9d1c0000-aaaa", branch_id: "9d1c0000-bbbb" } })).toBe(
      "ผู้ใช้: ไม่ทราบชื่อ · สาขา: ไม่ทราบสาขา",
    );
  });

  it("shows yes/no, days, times, VAT and empty values", () => {
    expect(
      text("branch_settings", { changes: { vat_rate: [7, 10], vat_enabled: [true, false], promptpay_id: ["0800000000", null] } }),
    ).toBe("คิด VAT: ใช่ → ไม่ใช่ · อัตรา VAT: 7% → 10% · เลขพร้อมเพย์: 0800000000 → ไม่มี");
    expect(
      text("class_schedules", { changes: { weekday: [1, 6], starts_at: ["17:00:00", "09:30:00"], capacity: [null, 20] } }),
    ).toBe("วัน: จันทร์ → เสาร์ · เวลาเริ่ม: 17:00 น. → 09:30 น. · รับได้ (คน): ไม่จำกัด → 20");
  });

  it("names class types, age limits and weekly limits", () => {
    expect(text("package_templates", { changes: { class_types: [["basic"], ["basic", "athletes"]], weekly_limit: [2, null] } })).toBe(
      "ประเภทคลาส: เบสิค → เบสิค + นักกีฬา · จองได้ต่อสัปดาห์ (ครั้ง): 2 → ไม่จำกัด",
    );
    expect(text("class_schedules", { changes: { class_type: ["basic", "run"], age_min: [null, 4] } })).toBe(
      "ประเภทคลาส: เบสิค → วิ่งเช้า · อายุตั้งแต่ (ปี): ไม่จำกัด → 4",
    );
  });

  it("keeps health and emergency values off the screen", () => {
    expect(text("students", { changes: { emergency_phone: true, medical_notes: true, nickname: ["ภูมิ", "พีพี"] } })).toBe(
      "ชื่อเล่น: ภูมิ → พีพี · แก้ไขข้อควรระวังสุขภาพ · แก้ไขเบอร์ติดต่อฉุกเฉิน",
    );
  });

  it("lists what was filled in on an added row, without ids and empty columns", () => {
    const row = {
      id: "t1",
      name: "4 ครั้ง / 30 วัน",
      price: 1800,
      sessions: null,
      branch_id: null,
      is_active: true,
      created_at: "2026-12-04T01:00:00Z",
      sort_order: 0,
      duration_days: 30,
      makeup_allowed: 1,
    };
    expect(text("package_templates", { new: row })).toBe(
      "ชื่อแพ็กเกจ: 4 ครั้ง / 30 วัน · ราคา: 1,800.00 บาท · จำนวนครั้ง: ไม่จำกัด · อายุ (วัน): 30 · ชดเชยได้ (ครั้ง): 1 · ใช้กับ: ทุกสาขา · เปิดขาย: ใช่ · ลำดับที่แสดง: 0",
    );
    expect(text("branches", { new: { id: "b2", code: "CNX", name: "สาขาเชียงใหม่", address: null, tax_id: null } })).toBe(
      "ชื่อสาขา: สาขาเชียงใหม่ · รหัสสาขา: CNX",
    );
  });

  it("counts columns without a label instead of naming them in English", () => {
    expect(text("package_templates", { changes: { price: [1, 2], secret: ["a", "b"], other: true } })).toBe(
      "ราคา: 1.00 → 2.00 บาท · อีก 2 ช่อง",
    );
    expect(text("holidays", { changes: { name: ["a", "b"], holiday_date: ["2026-12-05", "2026-12-06"] } })).toBe("ข้อมูล 2 ช่อง");
    expect(text("holidays", { new: { id: "h", branch_id: null, name: "วันพ่อ", holiday_date: "2026-12-05" } })).toBe("ข้อมูล 2 ช่อง");
  });

  it("shows nothing for rows written before this round", () => {
    expect(changeParts(t, "students", { nickname: "ใหม่" }, names)).toEqual([]);
    expect(changeParts(t, "students", null, names)).toEqual([]);
  });
});

describe("actionText", () => {
  const action = (a: string, entity: string, data: Record<string, unknown> | null = null) =>
    actionText(t, { action: a, entity, actor_id: "p1", data });

  it("names the table of a direct write", () => {
    expect(action("update_setting", "package_templates")).toBe("แก้ไขแพ็กเกจ");
    expect(action("update_setting", "branch_settings")).toBe("แก้ไขข้อมูลสาขา");
    expect(action("update_setting", "profiles")).toBe("แก้ไขผู้ใช้");
    expect(action("create_setting", "class_schedules")).toBe("เพิ่มตารางเรียน");
    expect(action("delete_setting", "profile_branches")).toBe("ลบสาขาของผู้ใช้");
  });

  it("keeps the label of other actions and has a Thai text for unknown ones", () => {
    expect(action("update", "students")).toBe("แก้ไขข้อมูลนักเรียน");
    expect(action("export_sales", "documents")).toBe("ดาวน์โหลดยอดขาย");
    expect(action("new_thing", "orders")).toBe("รายการอื่น");
    expect(action("update_setting", "new_table")).toBe("แก้ไขการตั้งค่า");
  });

  it("tells a withdrawn void request from a refused one", () => {
    expect(action("reject_void", "documents", { requested_by: "p2" })).toBe("ไม่อนุมัติการยกเลิกใบเสร็จ");
    expect(action("reject_void", "documents", { requested_by: "p1" })).toBe("ถอนคำขอยกเลิกใบเสร็จ");
  });
});

describe("factText", () => {
  it("shows the month and size of a sales download", () => {
    expect(factText(t, "month", "2026-11")).toBe("พ.ย. 2569");
    expect(factText(t, "rows", 42)).toBe("42 ใบเสร็จ");
  });

  it("shows a consent change in Thai", () => {
    expect(factText(t, "kind", "health")).toBe("ข้อมูลสุขภาพ");
    expect(factText(t, "granted", false)).toBe("ไม่ยินยอม");
    expect(factText(t, "by", "parent")).toBe("ผู้ปกครอง");
  });

  it("shows the corrected transfer date with the old one", () => {
    expect(factText(t, "transferred_on", ["2026-12-01", "2026-11-30"])).toBe("1 ธ.ค. 2569 → 30 พ.ย. 2569");
    expect(factText(t, "transferred_on", [null, "2026-11-30"])).toBe("ไม่มี → 30 พ.ย. 2569");
    expect(factText(t, "paid_on", "2026-11-30")).toBe("30 พ.ย. 2569");
  });
});

describe("subjectText", () => {
  it("says which row was changed", () => {
    expect(subjectText(t, "profiles", { full_name: "ครูเอ ทดสอบ" })).toBe("ครูเอ ทดสอบ");
    expect(subjectText(t, "price_settings", { key: "membership_new" })).toBe("ค่าสมาชิก (สมัครใหม่)");
    expect(subjectText(t, "class_schedules", { weekday: 1, starts_at: "17:00:00" })).toBe("จันทร์ 17:00 น.");
    expect(subjectText(t, "students", { first_name: "ภูมิ", last_name: "ทดสอบ" })).toBe("ภูมิ ทดสอบ");
    expect(subjectText(t, "students", null)).toBeNull();
  });
});

describe("Thai labels", () => {
  const { actions, columns, tables } = control.audit as unknown as {
    actions: Record<string, string>;
    tables: Record<string, string>;
    columns: Record<string, Record<string, string>>;
  };
  const thai = (s: string | undefined) => /[฀-๿]/.test(s ?? "");

  it("covers every table the history trigger is on", () => {
    const file = path.resolve(__dirname, "../../../../../packages/db/supabase/migrations/20261205000001_mvp2_2.sql");
    const list = /foreach t in array array\[([^\]]+)\]/.exec(readFileSync(file, "utf8"))?.[1] ?? "";
    const triggers = [...list.matchAll(/'(\w+)'/g)].map((m) => m[1]).concat("profiles");
    expect(triggers).toHaveLength(24);
    expect([...AUDIT_TABLES].sort()).toEqual(triggers.sort());
  });

  it("has a Thai label for every table, action and column", () => {
    for (const x of AUDIT_TABLES) expect(thai(tables[x]), x).toBe(true);
    for (const a of AUDIT_ACTIONS) expect(thai(actions[a]), a).toBe(true);
    for (const [table, kinds] of Object.entries(AUDIT_COLUMNS)) {
      for (const c of Object.keys(kinds)) expect(thai(columns[table]?.[c]), `${table}.${c}`).toBe(true);
    }
  });

  it("names the branches of a move and never shows their ids", () => {
    expect([factText(t, "from_branch", "b1", names), factText(t, "to_branch", "9d1c0000-bbbb", names)]).toEqual(["สาขาหลัก", "ไม่ทราบสาขา"]);
    expect([factText(t, "wrong_person", true), factText(t, "package_expires_on", "2026-12-20")]).toEqual(["ใช่", "20 ธ.ค. 2569"]);
  });
});
