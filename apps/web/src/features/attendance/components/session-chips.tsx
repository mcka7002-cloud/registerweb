"use client";

import { usePathname, useRouter } from "next/navigation";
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
  const router = useRouter();
  const pathname = usePathname();
  return (
    <div role="radiogroup" aria-label={label} className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
      {items.map((i) => (
        <ChoiceChip
          key={i.id}
          role="radio"
          selected={i.id === selectedId}
          onClick={() => router.replace(`${pathname}?session=${i.id}`, { scroll: false })}
        >
          {i.label}
        </ChoiceChip>
      ))}
    </div>
  );
}
