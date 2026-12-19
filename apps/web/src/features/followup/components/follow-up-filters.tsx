"use client";

import { useOptimistic } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { usePendingNav } from "@/components/pending-nav";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FOLLOW_UP_TABS, type FollowUpTab } from "../shared";

const ALL = "all";

/**
 * D11 filter row: chips ทั้งหมด / ไม่มาเรียน / แพ็กหมดไม่ต่อ with counts, and for admins a branch select. Both live in
 * the URL (`tab`, `branch`) so the server page reads the list once per choice.
 */
export function FollowUpFilters({
  tab,
  counts,
  branch,
  branches,
}: {
  tab: FollowUpTab;
  counts: Record<FollowUpTab, number>;
  /** The admin's branch choice ("all" = every branch); undefined hides the select. */
  branch?: string;
  branches?: { id: string; name: string }[];
}) {
  const t = useTranslations("followup");
  const { navigate } = usePendingNav();
  const [shown, setShown] = useOptimistic({ tab, branch: branch ?? ALL });
  const pathname = usePathname();

  function go(next: Partial<{ tab: FollowUpTab; branch: string }>) {
    const v = { ...shown, ...next };
    const params = new URLSearchParams();
    if (v.tab !== "all") params.set("tab", v.tab);
    if (v.branch !== ALL) params.set("branch", v.branch);
    const qs = params.toString();
    navigate(qs ? `${pathname}?${qs}` : pathname, { scroll: false, optimistic: () => setShown(v) });
  }

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <div role="radiogroup" aria-label={t("tabs.label")} className="flex flex-wrap gap-2">
        {FOLLOW_UP_TABS.map((k) => (
          <ChoiceChip key={k} role="radio" selected={shown.tab === k} onClick={() => go({ tab: k })}>
            {t(`tabs.${k}`, { count: counts[k] })}
          </ChoiceChip>
        ))}
      </div>
      {branch !== undefined && branches ? (
        <Select value={shown.branch} onValueChange={(v) => go({ branch: v })}>
          <SelectTrigger size="sm" className="h-11 font-medium sm:ml-auto" aria-label={t("branch.label")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL} className="min-h-11">
              {t("branch.all")}
            </SelectItem>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id} className="min-h-11">
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
    </div>
  );
}
