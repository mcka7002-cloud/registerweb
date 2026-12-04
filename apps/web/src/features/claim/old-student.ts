import type { CarryPackage } from "@/features/import/queries";

/** The fields of D10 that `add_old_student` reads (the same names as in the import file), in the order they stand on the page. */
export const OLD_STUDENT_FIELDS = [
  "birth_date",
  "first_name",
  "last_name",
  "nickname",
  "belt",
  "exam_count",
  "membership_expires_on",
  "package",
  "sessions_left",
  "package_expires_on",
] as const;
export type OldStudentField = (typeof OLD_STUDENT_FIELDS)[number];
export type OldStudentRow = Record<OldStudentField, string>;

export const EMPTY_ROW: OldStudentRow = {
  birth_date: "",
  first_name: "",
  last_name: "",
  nickname: "",
  belt: "0",
  exam_count: "",
  membership_expires_on: "",
  package: "",
  sessions_left: "",
  package_expires_on: "",
};

/**
 * What is sent: the form keeps the package as its id, `add_old_student` wants its stored name. Values typed into fields that
 * are no longer shown (no package chosen, unlimited package) are left out.
 */
export function oldStudentRow(form: OldStudentRow, packages: readonly CarryPackage[]): OldStudentRow {
  const chosen = packages.find((p) => p.id === form.package);
  return {
    ...form,
    package: chosen?.name ?? "",
    sessions_left: chosen && chosen.sessions !== null ? form.sessions_left : "",
    package_expires_on: chosen ? form.package_expires_on : "",
  };
}
