import { Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * M2d notice card (Figma 344:2000, top card): megaphone, "ประกาศจากสาขา…" in red, the text, and the posted date.
 * Used on the parent home and as the preview inside the D12b form, so the two always look the same.
 */
export function NoticeCard({
  from,
  body,
  date,
  tag,
  muted = false,
  className,
}: {
  from: string;
  body: React.ReactNode;
  date?: string;
  /** "สำคัญ" next to the heading, in the notification tab and the staff preview. */
  tag?: string;
  /** The preview before any text is typed. */
  muted?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl bg-primary-soft p-4", className)}>
      <Megaphone className="mt-0.5 size-[22px] shrink-0 text-primary" aria-hidden />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="flex flex-wrap items-center gap-2 text-meta font-semibold text-primary">
          {from}
          {tag ? <span className="rounded-full bg-primary px-2 py-0.5 text-help font-semibold text-primary-foreground">{tag}</span> : null}
        </p>
        <p className={cn("text-label break-words whitespace-pre-line", muted ? "text-muted-foreground" : "text-foreground")}>{body}</p>
        {date ? <p className="mt-1 text-meta text-muted-foreground">{date}</p> : null}
      </div>
    </div>
  );
}
