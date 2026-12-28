import { describe, expect, it } from "vitest";
import { filterUsers, roleFilter, usersHref } from "./user-filter";

const user = (role: "admin" | "teacher" | "customer" | "kiosk" | "branch_manager", full_name: string, email: string) => ({ role, full_name, email });
const users = [
  user("admin", "ผู้ดูแล ทดสอบ", "admin@demo.test"),
  user("teacher", "ครูสมชาย ทดสอบ", "teacher@demo.test"),
  user("branch_manager", "ผู้จัดการ ทดสอบ", "manager@demo.test"),
  user("customer", "คุณแม่ ทดสอบ", "Parent@demo.test"),
];

describe("users filter", () => {
  it("accepts only the four roles in the address", () => {
    expect(roleFilter("teacher")).toBe("teacher");
    for (const bad of [undefined, "", "all", "branch_manager", "root"]) expect(roleFilter(bad)).toBeNull();
  });

  it("searches name and email, then filters by role; the retired role counts as teacher", () => {
    const all = filterUsers(users, "", null);
    expect(all.shown).toHaveLength(4);
    expect(all.counts).toEqual({ all: 4, admin: 1, teacher: 2, customer: 1, kiosk: 0 });
    expect(filterUsers(users, "", "teacher").shown.map((u) => u.email)).toEqual(["teacher@demo.test", "manager@demo.test"]);
    expect(filterUsers(users, "  parent@ ", null).shown).toHaveLength(1);
  });

  it("counts the search result, not only the chosen role", () => {
    expect(filterUsers(users, "ครูสมชาย", "admin")).toEqual({ shown: [], counts: { all: 1, admin: 0, teacher: 1, customer: 0, kiosk: 0 } });
  });

  it("keeps the search and the role together in the address", () => {
    expect(usersHref("", null)).toBe("/admin/users");
    expect(usersHref("a b", "kiosk")).toBe("/admin/users?q=a+b&role=kiosk");
    expect(usersHref("", "admin")).toBe("/admin/users?role=admin");
  });
});
