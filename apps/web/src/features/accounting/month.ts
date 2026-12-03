/** A calendar month as "2026-11". Only years 2000–2099, so a Buddhist year (2569-11) is refused, not read as empty. */
export function isMonth(value: unknown): value is string {
  return typeof value === "string" && value.length === 7 && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
}

/** The month of `today` (YYYY-MM-DD, Bangkok) and the ones before it, newest first. */
export function recentMonths(today: string, count: number): string[] {
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7));
}

const THAI_MONTH = new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric", timeZone: "UTC" });

/** "พฤศจิกายน 2569" */
export function formatThaiMonth(month: string): string {
  return THAI_MONTH.format(new Date(`${month}-01T00:00:00Z`));
}

/** Address of the page or the file for a month and branch; null = all branches. */
export function salesHref(path: "/admin/sales" | "/admin/sales/export", month: string, branchId: string | null): string {
  return `${path}?${new URLSearchParams({ month, ...(branchId ? { branch: branchId } : {}) })}`;
}
