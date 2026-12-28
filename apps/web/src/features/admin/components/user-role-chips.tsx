"use client";

import { useOptimistic } from "react";
import { useTranslations } from "next-intl";
import { usePendingNav } from "@/components/pending-nav";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { ASSIGNABLE_ROLES, usersHref, type Assignable } from "../user-filter";

/** Role chips with counts; the choice lives in the URL next to the search. */
export function UserRoleChips({ q, role, counts }: { q: string; role: Assignable | null; counts: Record<"all" | Assignable, number> }) {
  const t = useTranslations("admin.users");
  const tc = useTranslations();
  const { navigate } = usePendingNav();
  const [shown, setShown] = useOptimistic(role);

  return (
    <div role="group" aria-label={t("filterByRole")} className="flex flex-wrap gap-2">
      {[null, ...ASSIGNABLE_ROLES].map((r) => (
        <ChoiceChip key={r ?? "all"} selected={shown === r} onClick={() => navigate(usersHref(q, r), { optimistic: () => setShown(r) })}>
          {r ? tc(`roles.${r}`) : t("allRoles")} {counts[r ?? "all"]}
        </ChoiceChip>
      ))}
    </div>
  );
}
