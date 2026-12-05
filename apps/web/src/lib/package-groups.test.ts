import type { ClassType } from "@registerweb/domain";
import { describe, expect, it } from "vitest";
import { packageAfterSwitch, packageChoice, packageGroups, sharedDiscount } from "./package-groups";

const p = (id: string, class_types: ClassType[], duration_days: number, price = 100, list_price: number | null = null) => ({
  id,
  class_types,
  duration_days,
  price,
  list_price,
});
const list = [
  p("b4", ["basic"], 30),
  p("b8", ["basic"], 30),
  p("b12x3", ["basic"], 90, 5130, 5400),
  p("a4", ["athletes"], 30),
  p("ab", ["athletes", "basic"], 30),
  p("run", ["run"], 30),
];

describe("package groups", () => {
  it("groups by class types in the admin's order", () => {
    expect(packageGroups(list).map((g) => [g.key, g.packages.map((x) => x.id)])).toEqual([
      ["basic", ["b4", "b8", "b12x3"]],
      ["athletes", ["a4"]],
      ["basic+athletes", ["ab"]],
      ["run", ["run"]],
    ]);
  });

  it("shows the group and length of the chosen package", () => {
    const c = packageChoice(list, "b12x3");
    expect([c.group?.key, c.durations, c.days, c.shown.map((x) => x.id)]).toEqual(["basic", [30, 90], 90, ["b12x3"]]);
  });

  it("falls back to the first package, and to nothing without packages", () => {
    expect(packageChoice(list, "gone").shown.map((x) => x.id)).toEqual(["b4", "b8"]);
    expect(packageChoice([], "x")).toEqual({ groups: [], group: undefined, durations: [], days: undefined, shown: [] });
  });

  it("keeps the length when the other group has it", () => {
    const [basic, athletes] = packageGroups(list);
    expect(packageAfterSwitch(athletes, 90).id).toBe("a4");
    expect(packageAfterSwitch(basic, 90).id).toBe("b12x3");
  });

  it("names a discount only when it is the same for all", () => {
    expect(sharedDiscount([p("a", ["basic"], 90, 5130, 5400), p("b", ["basic"], 90, 7125, 7500)])).toBe(5);
    expect(sharedDiscount([p("a", ["basic"], 90, 5130, 5400), p("b", ["basic"], 90, 100)])).toBeNull();
    expect(sharedDiscount([p("a", ["basic"], 30)])).toBeNull();
    expect(sharedDiscount([])).toBeNull();
  });
});
