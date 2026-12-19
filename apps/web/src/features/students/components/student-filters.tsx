"use client";

import { useOptimistic, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { usePendingNav } from "@/components/pending-nav";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type ListFilter = "all" | "soon" | "expired";
const ALL = "all";

/**
 * D2 filter row: search box, chips ทั้งหมด / ใกล้หมด / หมดอายุ with counts, belt and status selects, result count.
 * Everything lives in the URL (`q`, `f`, `belt`, `status`) so the server page does the filtering; changes reset `page`.
 */
export function StudentFilters({
  q,
  filter,
  belt,
  status,
  counts,
  belts,
  total,
}: {
  q: string;
  filter: ListFilter;
  belt: string;
  status: string;
  counts: Record<ListFilter, number>;
  belts: { id: number; name: string }[];
  total: number;
}) {
  const t = useTranslations("students");
  const { navigate } = usePendingNav();
  const pathname = usePathname();
  const [text, setText] = useState(q);
  const [shown, setShown] = useOptimistic({ f: filter, belt, status });

  function go(next: Partial<{ q: string; f: ListFilter; belt: string; status: string }>) {
    const v = { q: text, ...shown, ...next };
    const params = new URLSearchParams();
    if (v.q.trim()) params.set("q", v.q.trim());
    if (v.f !== "all") params.set("f", v.f);
    if (v.belt !== ALL) params.set("belt", v.belt);
    if (v.status !== ALL) params.set("status", v.status);
    const qs = params.toString();
    navigate(qs ? `${pathname}?${qs}` : pathname, { scroll: false, optimistic: () => setShown(v) });
  }

  const chips: { key: ListFilter; label: string }[] = [
    { key: "all", label: t("list.chipAll", { count: counts.all }) },
    { key: "soon", label: t("list.chipSoon", { count: counts.soon }) },
    { key: "expired", label: t("list.chipExpired", { count: counts.expired }) },
  ];

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <form
        role="search"
        className="w-full sm:w-[360px]"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: text });
        }}
      >
        <label className="flex h-11 items-center gap-2.5 rounded-md border border-input bg-card px-3.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
          <Search className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
          <span className="sr-only">{t("list.search")}</span>
          <input
            name="q"
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("list.search")}
            className="h-full min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-muted-foreground sm:text-label"
          />
        </label>
      </form>
      <div role="radiogroup" aria-label={t("list.filters")} className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <ChoiceChip key={c.key} role="radio" selected={shown.f === c.key} onClick={() => go({ f: c.key })}>
            {c.label}
          </ChoiceChip>
        ))}
      </div>
      <Select value={shown.belt} onValueChange={(v) => go({ belt: v })}>
        <SelectTrigger size="sm" className="h-11 font-medium" aria-label={t("list.belt")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("list.allBelts")}</SelectItem>
          {belts.map((b) => (
            <SelectItem key={b.id} value={String(b.id)}>
              {b.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={shown.status} onValueChange={(v) => go({ status: v })}>
        <SelectTrigger size="sm" className="h-11 font-medium" aria-label={t("list.status")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("list.allStatuses")}</SelectItem>
          <SelectItem value="active">{t("detail.statuses.active")}</SelectItem>
          <SelectItem value="inactive">{t("detail.statuses.inactive")}</SelectItem>
        </SelectContent>
      </Select>
      <p className="ml-auto text-meta text-muted-foreground">{t("list.count", { count: total })}</p>
    </div>
  );
}
