import { Fragment } from "react";
import { cn } from "@/lib/utils";

/** "4 ธ.ค. 2569 · รุ่น 2026-12": a line breaks between the parts, never inside a date or a version. */
export function ConsentMeta({ parts, className }: { parts: (string | null)[]; className?: string }) {
  const shown = parts.filter((p) => p !== null);
  if (shown.length === 0) return null;
  return (
    <p className={cn("text-meta break-words text-muted-foreground", className)}>
      {shown.map((p, i) => (
        <Fragment key={p}>
          {i > 0 ? " · " : null}
          <span className="inline-block">{p}</span>
        </Fragment>
      ))}
    </p>
  );
}
