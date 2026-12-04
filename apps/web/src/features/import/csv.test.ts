import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { IMPORT_COLUMNS, parseImportCsv, REQUIRED_COLUMNS } from "./csv";

const OLD_HEADER =
  "code,first_name,last_name,first_name_en,last_name_en,nickname,birth_date,gender,belt,membership_expires_on,guardian_name,guardian_relation,guardian_phone";
const NEW_HEADER = `${OLD_HEADER},exam_count,package,sessions_left,package_expires_on`;

const rowsOf = (text: string) => {
  const r = parseImportCsv(text);
  if (!r.ok) throw new Error(r.error);
  return r.rows;
};

describe("parseImportCsv", () => {
  it("reads the carried-over columns", () => {
    const [row] = rowsOf(`${NEW_HEADER}\r\n,ใบบัว,ทดสอบ,,,บัว,15/03/2558,,สายเหลือง 1,,,,,6,8 ครั้ง / 30 วัน,3,31/12/2569\r\n`);
    expect(row).toMatchObject({
      first_name: "ใบบัว",
      first_name_en: "",
      exam_count: "6",
      package: "8 ครั้ง / 30 วัน",
      sessions_left: "3",
      package_expires_on: "31/12/2569",
    });
  });

  it("still takes a file from before the carried-over columns", () => {
    const [row] = rowsOf(`${OLD_HEADER}\nOLD-1,ใจดี,ทดสอบ,Jaidee,Thodsob,,15/03/2558,,,,,,`);
    expect(Object.keys(row)).toEqual([...IMPORT_COLUMNS]);
    expect(row).toMatchObject({ code: "OLD-1", exam_count: "", package: "", sessions_left: "", package_expires_on: "" });
  });

  it("needs only names and birth date as headers, in any order and case", () => {
    expect(rowsOf("Birth_Date, LAST_NAME ,first_name\n2015-03-15,ทดสอบ,ใจดี")[0]).toMatchObject({
      first_name: "ใจดี",
      last_name: "ทดสอบ",
      birth_date: "2015-03-15",
    });
    expect(parseImportCsv("first_name,nickname\nใจดี,ใจ")).toEqual({
      ok: false,
      error: "MISSING_HEADERS",
      missing: ["last_name", "birth_date"],
    });
    expect(REQUIRED_COLUMNS).not.toContain("first_name_en");
  });

  it("keeps commas and line breaks inside quotes, skips blank lines and refuses an empty file", () => {
    const rows = rowsOf('first_name,last_name,birth_date,package\n"ใจ,ดี","ทด\nสอบ",2015-03-15,"8 ครั้ง / 30 วัน"\n,,,\n');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ first_name: "ใจ,ดี", last_name: "ทด\nสอบ", package: "8 ครั้ง / 30 วัน" });
    expect(parseImportCsv("\n\n")).toEqual({ ok: false, error: "EMPTY_FILE" });
  });
});

describe("public/templates/students-import.csv", () => {
  const file = readFileSync("public/templates/students-import.csv", "utf8");

  it("starts with a BOM, so Excel reads the Thai text", () => {
    expect(file.charCodeAt(0)).toBe(0xfeff);
  });

  it("has every column in order, and a filled-in example", () => {
    expect(file.slice(1).split(/\r?\n/)[0]).toBe(IMPORT_COLUMNS.join(","));
    const [example] = rowsOf(file);
    expect(Object.values(example).every((v) => v !== "")).toBe(true);
    expect(example).toMatchObject({ package: "8 ครั้ง / 30 วัน", sessions_left: "3" });
  });
});
