import { cn } from "@/lib/utils";

/**
 * Page title row (Figma D1 "Page header"): Mitr Medium 26 on phones / 28 on desktop, a 15 px description, and
 * actions or a summary box (e.g. "รับเงินวันนี้") on the right. Stacks on phones.
 */
export function PageHeader({
  title,
  description,
  actions,
  desktopTitleOnly = false,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Hide the title below lg, where a FocusHeader already shows it; the description and actions stay. */
  desktopTitleOnly?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="grid min-w-0 gap-1">
        <h1 className={cn("text-title-sm text-foreground lg:text-title", desktopTitleOnly && "max-lg:hidden")}>{title}</h1>
        {description ? <p className="text-label text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
