import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";
import { initialOf } from "./initial";
import { activeFold, isActive, navGroupsFor, navSections, tabsFor } from "./nav-config";

describe("initialOf", () => {
  it("skips the title and a leading vowel", () => {
    expect(initialOf("ครูเอ ทดสอบ")).toBe("อ");
    expect(initialOf("ผู้ดูแล ทดสอบ")).toBe("ผ");
    expect(initialOf("คุณแม่ ทดสอบ")).toBe("ม");
    expect(initialOf("  ")).toBe("?");
    expect(initialOf("anna")).toBe("A");
  });
});

describe("cn keeps the type scale next to a text colour", () => {
  it("does not drop text-title when a colour follows", () => {
    expect(cn("text-title", "text-muted-foreground")).toBe("text-title text-muted-foreground");
    expect(cn("text-meta", "text-help")).toBe("text-help");
  });
});

describe("navigation", () => {
  it("prefers the most specific item", () => {
    const all = ["/portal", "/portal/card", "/register"];
    expect(isActive("/portal/card/abc", "/portal", all)).toBe(false);
    expect(isActive("/portal/card/abc", "/portal/card", all)).toBe(true);
    expect(isActive("/portal/buy/abc", "/portal", all)).toBe(true);
  });

  it("gives each role the Figma 09 groups and tabs", () => {
    expect(navGroupsFor("admin").map((g) => g.key)).toEqual(["groupDaily", "groupAdmin"]);
    expect(navGroupsFor("teacher").map((g) => g.key)).toEqual(["groupDaily", "groupTools"]);
    expect(navGroupsFor("customer")).toEqual([]);
    expect(tabsFor("customer").map((t) => t.href)).toEqual(["/portal", "/portal/card", "/portal/notices", "/register"]);
    expect(tabsFor("teacher").map((t) => t.href)).toEqual(["/staff/sessions", "/staff/trials", "/staff/students"]);
    expect(tabsFor("admin")).toEqual([]);
    expect(navGroupsFor("teacher")[0].items.map((i) => i.key)).toContain("notices");
    expect(navGroupsFor("teacher")[1].items.map((i) => i.key)).toEqual(["kiosk"]);
    expect(navGroupsFor("admin")[1].items.map((i) => i.key)).toContain("import");
  });
});

describe("owner menu folds", () => {
  const admin = navGroupsFor("admin")[1].items;

  it("folds the owner group into school settings and reports", () => {
    expect(navSections(admin).map((s) => [s.fold, s.items.map((i) => i.key)])).toEqual([
      ["foldSettings", ["branches", "schedule", "holidays", "packages", "users"]],
      ["foldReports", ["queue", "sales", "import", "audit"]],
    ]);
  });

  it("leaves every other group flat", () => {
    for (const group of [navGroupsFor("admin")[0], ...navGroupsFor("teacher")]) {
      expect(navSections(group.items)).toEqual([{ fold: null, items: group.items }]);
    }
  });

  it("opens the fold that holds the current page", () => {
    expect(activeFold(admin, "/admin/users")).toBe("foldSettings");
    expect(activeFold(admin, "/admin/sales/export")).toBe("foldReports");
    expect(activeFold(admin, "/admin")).toBeNull();
    expect(activeFold(admin, "/staff/students")).toBeNull();
  });
});
