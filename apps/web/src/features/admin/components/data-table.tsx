import { Table } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/**
 * Back-office table look from Figma D5 "Packages table": white card, 1 px line, radius 16, sunken header row with
 * SemiBold 14 ink-2 labels, 15 px rows 14 px tall padding, 20 px side padding, 16 px between cells.
 * Use the shadcn Table parts inside and give header/body cells the classes below.
 */
export function DataTable({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border bg-card", className)}>
      <Table className="text-label">{children}</Table>
    </div>
  );
}

/** Header cell: 10 px vertical padding, SemiBold 14 ink-2. */
export const TH = "h-auto px-2 py-2.5 text-meta font-semibold text-muted-foreground first:pl-5 last:pr-5";

/** Body cell: 14 px vertical padding. */
export const TD = "px-2 py-3.5 first:pl-5 last:pr-5";
