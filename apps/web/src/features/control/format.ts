/** Thai date + time in Bangkok, e.g. "16 พ.ย. 2569 14:05". */
export function formatThaiDateTime(iso: string, month: "short" | "long" = "short"): string {
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month,
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(new Date(iso));
}

/** Thai date of a timestamp in Bangkok, e.g. "16 พ.ย. 2569". */
export function formatThaiDay(iso: string): string {
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(new Date(iso));
}

/** Date range of two YYYY-MM-DD days, year once when both are in the same year: "15 พ.ย. – 15 ธ.ค. 2569". */
export function formatThaiDayRange(from: string, to: string): string {
  const fmt = (ymd: string, withYear: boolean) =>
    new Intl.DateTimeFormat("th-TH", {
      day: "numeric",
      month: "short",
      ...(withYear ? { year: "numeric" } : {}),
      timeZone: "UTC",
    }).format(new Date(`${ymd}T00:00:00Z`));
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${fmt(from, !sameYear)} – ${fmt(to, true)}`;
}
