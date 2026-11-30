import { cn } from "@/lib/utils";

/**
 * Page title row (Figma D1 "Page header"): Mitr Medium 26 on phones / 28 on desktop, a 15 px description, and
 * actions or a summary box (e.g. "รับเงินวันนี้") on the right. Stacks on phones.
 */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="grid min-w-0 gap-1">
        <h1 className="text-title-sm text-foreground lg:text-title">{title}</h1>
        {description ? <p className="text-label text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
