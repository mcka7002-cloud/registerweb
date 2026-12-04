import { CLASS_TYPES, type ClassType } from "@registerweb/domain";

/** The part of a package that decides where it stands in a list to choose from. */
export interface GroupedPackage {
  id: string;
  class_types: readonly ClassType[];
  duration_days: number;
  price: number;
  list_price: number | null;
}

const keyOf = (types: readonly ClassType[]) => CLASS_TYPES.filter((x) => types.includes(x)).join("+");

export interface PackageGroup<P extends GroupedPackage> {
  key: string;
  types: ClassType[];
  packages: P[];
}

/** Packages by the class types they book, in the order the list came in (the admin's order). */
export function packageGroups<P extends GroupedPackage>(packages: readonly P[]): PackageGroup<P>[] {
  const groups = new Map<string, PackageGroup<P>>();
  for (const p of packages) {
    const key = keyOf(p.class_types);
    const group = groups.get(key) ?? { key, types: CLASS_TYPES.filter((x) => p.class_types.includes(x)), packages: [] };
    group.packages.push(p);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export interface PackageChoice<P extends GroupedPackage> {
  groups: PackageGroup<P>[];
  group: PackageGroup<P> | undefined;
  /** Lengths in days offered in this group, shortest first. */
  durations: number[];
  days: number | undefined;
  /** What to show: the packages of the chosen group and length. */
  shown: P[];
}

/** The group, length and list that belong to the chosen package (the first one when nothing valid is chosen). */
export function packageChoice<P extends GroupedPackage>(packages: readonly P[], chosenId: string): PackageChoice<P> {
  const groups = packageGroups(packages);
  const chosen = packages.find((p) => p.id === chosenId) ?? packages[0];
  const group = chosen && groups.find((g) => g.key === keyOf(chosen.class_types));
  const durations = [...new Set(group?.packages.map((p) => p.duration_days))].sort((a, b) => a - b);
  const days = chosen?.duration_days;
  return { groups, group, durations, days, shown: group?.packages.filter((p) => p.duration_days === days) ?? [] };
}

/** The package to select after switching the group or the length: the same length if the new group has it. */
export function packageAfterSwitch<P extends GroupedPackage>(group: PackageGroup<P>, days: number | undefined): P {
  return group.packages.find((p) => p.duration_days === days) ?? group.packages[0];
}

/** "ลด 5%" when every package of that length is reduced by the same whole percentage, else null. */
export function sharedDiscount(packages: readonly GroupedPackage[]): number | null {
  const percents = new Set(packages.map((p) => (p.list_price ? Math.round((1 - p.price / p.list_price) * 100) : 0)));
  const [only] = percents;
  return percents.size === 1 && only > 0 ? only : null;
}
