"use client";

import { useOptimistic } from "react";
import { usePathname } from "next/navigation";
import { usePendingNav } from "@/components/pending-nav";
import { ChoiceChip } from "@/components/ui/choice-chip";

/** Class-time chips of T1 (single choice): picking one opens its roster through `?session=<id>`. */
export function SessionChips({
  items,
  selectedId,
  label,
}: {
  items: { id: string; label: string }[];
  selectedId: string;
  label: string;
}) {
  const { navigate } = usePendingNav();
  const [shown, setShown] = useOptimistic(selectedId);
  const pathname = usePathname();
  return (
    <div role="radiogroup" aria-label={label} className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
      {items.map((i) => (
        <ChoiceChip
          key={i.id}
          role="radio"
          selected={i.id === shown}
          onClick={() =>
            navigate(`${pathname}?session=${i.id}`, { replace: true, scroll: false, scope: "roster", optimistic: () => setShown(i.id) })
          }
        >
          {i.label}
        </ChoiceChip>
      ))}
    </div>
  );
}
