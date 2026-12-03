/**
 * Where a demo step starts, by `<doc>-<step number>` (docs/mvp1/demo-th.md step 7 = `mvp1-7`). A step that is not
 * listed opens the role's home page, so a new demo script works before anyone adds it here.
 */
const STEP_PAGES: Readonly<Record<string, string>> = {
  "mvp1-2": "/admin/branches",
  "mvp1-3": "/admin/users",
  "mvp1-3.1": "/admin/users",
  "mvp1-4": "/register",
  "mvp1-5": "/staff/registrations",
  "mvp1-6": "/portal",
  "mvp1-7": "/staff/payments",
  "mvp1-7.1": "/staff/payments",
  "mvp1-8": "/staff/students",
  "mvp1-9": "/kiosk",
  "mvp1-10": "/portal",
  "mvp2-1": "/staff/registrations",
  "mvp2-2": "/portal",
  "mvp2-3": "/staff/trials",
  "mvp2-4": "/staff/sessions",
  "mvp2-5": "/staff/sessions",
  "mvp2-6": "/staff/sessions",
  "mvp2-7": "/staff/students",
  "mvp2-7.1": "/admin/queue",
  "mvp2-7.2": "/staff/students",
  "mvp2-8": "/portal/card",
  "mvp2-8.1": "/kiosk",
  "mvp2-9": "/admin/audit",
  "mvp2-10": "/admin/import",
  "mvp2-10.1": "/staff/students",
  "mvp2-12": "/login",
};

/** Pages the setups link to. */
const NAMED_PAGES: Readonly<Record<string, string>> = {
  kiosk: "/kiosk",
  payments: "/staff/payments",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const lookUp = (map: Readonly<Record<string, string>>, key: string | null) =>
  Object.entries(map).find(([k]) => k === key)?.[1];

/** The path to open. Always one of the fixed paths above (or the parent's page of one student), never a given URL. */
export function pageFor({ step, page, student }: { step: string | null; page: string | null; student: string | null }): string {
  if (student && UUID.test(student)) return `/portal?s=${student}`;
  return lookUp(NAMED_PAGES, page) ?? lookUp(STEP_PAGES, step) ?? "/";
}
