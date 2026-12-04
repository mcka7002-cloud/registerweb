import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import messages from "./messages.th.json";
import { pageFor } from "./pages";
import { DEV_USERS, openHref, SIGNED_IN_USERS } from "./roles";
import { SETUPS } from "./setups";
import { demoFolders, inlineParts, parseDemoScript, usersFor } from "./steps";

const script = (doc: string) =>
  parseDemoScript(doc, readFileSync(path.resolve(__dirname, "../../../../../docs", doc, "demo-th.md"), "utf8"));

describe("demo scripts", () => {
  const mvp1 = script("mvp1");
  const mvp2 = script("mvp2");
  const step = (id: string) => [...mvp1.steps, ...mvp2.steps].find((s) => s.id === id);

  it("reads every step and no row of the other tables", () => {
    expect(mvp1.steps.map((s) => s.number)).toEqual(["1", "2", "3", "3.1", "4", "5", "6", "7", "7.1", "8", "9", "10"]);
    expect(mvp2.steps.map((s) => s.number)).toEqual([
      "1", "2", "3", "4", "5", "6", "7", "7.1", "7.2", "8", "8.1", "9", "10", "10.1", "11", "12",
    ]);
    for (const s of [...mvp1.steps, ...mvp2.steps]) {
      expect(s.todo, s.id).not.toBe("");
      expect(s.expect, s.id).not.toBe("");
    }
  });

  it("knows who does each step", () => {
    expect(step("mvp1-1")?.users).toEqual(SIGNED_IN_USERS);
    expect(step("mvp1-9")?.users).toEqual(["kiosk"]);
    expect(step("mvp2-4")?.users).toEqual(["manager"]);
    expect(step("mvp2-5")?.users).toEqual(["teacher"]);
    expect(step("mvp2-11")?.users).toEqual([]); // cloud only
    expect(step("mvp2-12")?.users).toEqual(["guest"]);
    const without = [...mvp1.steps, ...mvp2.steps].filter((s) => s.users.length === 0).map((s) => s.id);
    expect(without).toEqual(["mvp2-11"]);
    expect(usersFor("ใครก็ไม่รู้")).toEqual([]);
  });

  it("opens the second admin for a step that needs another admin", () => {
    expect(usersFor("admin คนที่ 2")).toEqual(["admin2"]);
    expect(usersFor("admin")).toEqual(["admin"]);
    expect(usersFor("ครูสาขาสอง")).toEqual(["teacher2"]);
    expect(usersFor("ผู้ปกครองใหม่ บนมือถือ")).toEqual(["newparent"]);
  });

  it("finds the demo scripts of every round, oldest first", () => {
    expect(demoFolders(["redesign-09", "mvp10", "mvp3b", "mvp2.2", "adr", "mvp3a", "mvp2", "mvp1", "mvp2.x"])).toEqual([
      "mvp1", "mvp2", "mvp2.2", "mvp3a", "mvp3b", "mvp10",
    ]);
  });

  it("splits bold and code, and keeps only the text of links", () => {
    expect(inlineParts("กด **อนุมัติ** ที่ `/login` ดู [คู่มือ](x.md)")).toEqual([
      { text: "กด " },
      { text: "อนุมัติ", style: "bold" },
      { text: " ที่ " },
      { text: "/login", style: "code" },
      { text: " ดู คู่มือ" },
    ]);
  });
});

describe("pages", () => {
  const open = (p: Partial<Parameters<typeof pageFor>[0]>) => pageFor({ step: null, page: null, student: null, ...p });

  it("opens only fixed paths", () => {
    expect(open({ step: "mvp1-7" })).toBe("/staff/payments");
    expect(open({ page: "kiosk" })).toBe("/kiosk");
    expect(open({ student: "22222222-0000-0000-0000-000000000004" })).toBe("/portal?s=22222222-0000-0000-0000-000000000004");
    for (const bad of ["https://example.com", "//example.com", "constructor", "mvp9-1"]) {
      expect(open({ step: bad, page: bad, student: bad })).toBe("/");
    }
  });

  it("gives each user an address of their own", () => {
    expect(openHref("teacher", "3000", { step: "mvp1-7.1" })).toBe("http://teacher.localhost:3000/dev/open?as=teacher&step=mvp1-7.1");
    expect(openHref("kiosk", "")).toBe("http://kiosk.localhost/dev/open?as=kiosk");
  });
});

describe("Thai texts", () => {
  it("has a name for every user and a name and hint for every setup", () => {
    for (const u of DEV_USERS) expect(messages.users, u.key).toHaveProperty(u.key);
    for (const s of SETUPS) {
      expect(messages.setups, s.name).toHaveProperty(s.name);
      expect(messages.setups, s.name).toHaveProperty(`${s.name}Hint`);
    }
  });
});
