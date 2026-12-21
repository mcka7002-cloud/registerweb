"use client";

import { useOptimistic } from "react";
import { useTranslations } from "next-intl";
import { usePendingNav } from "@/components/pending-nav";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { salesHref } from "../month";

const ALL = "all";

/** D8 month and branch pickers. Both live in the URL (`month`, `branch`), so the server page reads the rows. */
export function SalesFilters({
  month,
  months,
  branchId,
  branches,
}: {
  month: string;
  months: { value: string; label: string }[];
  branchId: string | null;
  branches: { id: string; name: string }[];
}) {
  const t = useTranslations("accounting");
  const { navigate } = usePendingNav();
  const [shown, setShown] = useOptimistic({ month, branchId });
  const go = (m: string, b: string | null) =>
    navigate(salesHref("/admin/sales", m, b), { scroll: false, optimistic: () => setShown({ month: m, branchId: b }) });

  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-[repeat(2,240px)]">
      <Field label={t("month")} htmlFor="sales-month">
        <Select value={shown.month} onValueChange={(m) => go(m, shown.branchId)}>
          <SelectTrigger id="sales-month" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {months.map((m) => (
              <SelectItem key={m.value} value={m.value} className="min-h-11">
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label={t("columns.branch")} htmlFor="sales-branch">
        <Select value={shown.branchId ?? ALL} onValueChange={(b) => go(shown.month, b === ALL ? null : b)}>
          <SelectTrigger id="sales-branch" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value={ALL} className="min-h-11">
              {t("allBranches")}
            </SelectItem>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id} className="min-h-11">
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  );
}
