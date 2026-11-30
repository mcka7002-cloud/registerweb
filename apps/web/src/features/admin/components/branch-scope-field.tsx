"use client";

import { useTranslations } from "next-intl";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const ALL_BRANCHES = "all";

/**
 * "ใช้กับ" (Figma D5b): ทุกสาขา or เฉพาะสาขา chips; เฉพาะสาขา shows a branch select. `value` is a branch id or
 * ALL_BRANCHES.
 */
export function BranchScopeField({
  id,
  value,
  onChange,
  branches,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  branches: { id: string; code: string; name: string }[];
}) {
  const t = useTranslations("admin.packages");
  const one = value !== ALL_BRANCHES;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-meta font-semibold">{t("scope")}</legend>
      <div role="radiogroup" aria-label={t("scope")} className="flex flex-wrap gap-2">
        <ChoiceChip role="radio" selected={!one} onClick={() => onChange(ALL_BRANCHES)}>
          {t("allBranches")}
        </ChoiceChip>
        <ChoiceChip
          role="radio"
          selected={one}
          disabled={branches.length === 0}
          onClick={() => {
            if (!one && branches[0]) onChange(branches[0].id);
          }}
        >
          {t("oneBranch")}
        </ChoiceChip>
      </div>
      {one ? (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={id} className="w-full" aria-label={t("pickBranch")}>
            <SelectValue placeholder={t("pickBranch")} />
          </SelectTrigger>
          <SelectContent>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.code} · {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
    </fieldset>
  );
}
