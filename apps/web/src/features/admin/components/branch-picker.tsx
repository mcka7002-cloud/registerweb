"use client";

import { useOptimistic } from "react";
import { usePathname } from "next/navigation";
import { usePendingNav } from "@/components/pending-nav";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Branch select that writes `?branch=<id>` to the current URL. */
export function BranchPicker({
  branches,
  value,
  label,
}: {
  branches: { id: string; code: string; name: string }[];
  value: string;
  label: string;
}) {
  const { navigate } = usePendingNav();
  const [shown, setShown] = useOptimistic(value);
  const pathname = usePathname();
  return (
    <Select value={shown} onValueChange={(id) => navigate(`${pathname}?branch=${id}`, { optimistic: () => setShown(id) })}>
      <SelectTrigger aria-label={label} className="min-w-56 bg-card">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {branches.map((b) => (
          <SelectItem key={b.id} value={b.id}>
            {b.code} · {b.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
