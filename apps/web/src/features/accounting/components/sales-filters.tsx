"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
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
  const router = useRouter();
  const go = (m: string, b: string | null) => router.push(salesHref("/admin/sales", m, b), { scroll: false });

  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-[repeat(2,240px)]">
      <Field label={t("month")} htmlFor="sales-month">
        <Select value={month} onValueChange={(m) => go(m, branchId)}>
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
        <Select value={branchId ?? ALL} onValueChange={(b) => go(month, b === ALL ? null : b)}>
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
