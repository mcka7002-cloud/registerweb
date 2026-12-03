import { cn } from "@/lib/utils";

/**
 * Bottom bar pinned to the screen edge (Figma M3 "Bottom bar", T3, D1e): white, line on top, the main button on the
 * right and an optional summary (e.g. ยอดชำระ) on the left. Place it last inside the page; it sticks while scrolling.
 */
export function StickyActionBar({ summary, children, className }: { summary?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-30 -mx-5 -mb-4 mt-auto flex items-center gap-3 border-t bg-card px-5 pt-3.5 pb-[max(1.75rem,env(safe-area-inset-bottom))]",
        className,
      )}
    >
      {summary ? <div className="shrink-0">{summary}</div> : null}
      <div className="flex min-w-0 flex-1 justify-end gap-3 [&>*]:flex-1">{children}</div>
    </div>
  );
}
