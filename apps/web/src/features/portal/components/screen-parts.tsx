import { Fragment } from "react";
import { Check, CircleAlert } from "lucide-react";
import { Mascot } from "@/components/brand";
import { cn } from "@/lib/utils";

/**
 * Full-screen parent states (M1b, M5b, M6b) have no app bar or tab bar. This uses the same `data-focus-page` hook
 * as FocusHeader (globals.css hides `[data-app-chrome="mobile"]`), without drawing a back header.
 */
export function HideAppChrome() {
  return <div data-focus-page hidden />;
}

/**
 * Thai has no spaces between words, so the browser may break a headline mid-phrase ("ในที่ / เดียว"). Each
 * space-separated phrase stays on one line, as in Figma M1.
 */
export function Phrases({ text }: { text: string }) {
  return text.split(" ").map((p, i) => (
    <Fragment key={i}>
      {i > 0 ? " " : null}
      <span className="inline-block">{p}</span>
    </Fragment>
  ));
}

/** Mascot row on the sign-in screens (M1, M1b): white card, mascot 56 × 74, SemiBold 15 title and 14 px body. */
export function MascotNote({ title, body }: { title: React.ReactNode; body: React.ReactNode }) {
  return (
    <div className="flex w-full items-center gap-4 rounded-xl border bg-card p-4">
      <Mascot className="h-[74px] w-14 object-contain" />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="text-label font-semibold">{title}</p>
        <p className="text-meta text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}

/** Green ring with a check (M5b, M6b): 96 px circle, 48 px glyph. */
export function OkRing({ className }: { className?: string }) {
  return (
    <div className={cn("flex size-24 shrink-0 items-center justify-center rounded-full bg-success-foreground", className)}>
      <Check className="size-12 text-primary-foreground" strokeWidth={1.25} aria-hidden />
    </div>
  );
}

/** Quiet note under a card (M4, M5): alert glyph 18 + 14 px ink-2 text. */
export function InlineNote({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex w-full items-start gap-2.5 px-1 text-meta text-muted-foreground", className)}>
      <CircleAlert className="mt-0.5 size-[18px] shrink-0 text-subtle-foreground" aria-hidden />
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  );
}

/** Red-bordered error box (M5c "ส่งสลิปไม่สำเร็จ", sign-in errors): alert 20, SemiBold 15 title, 14 px ink body. */
export function ErrorBox({ title, body, className }: { title: React.ReactNode; body?: React.ReactNode; className?: string }) {
  return (
    <div role="alert" className={cn("flex w-full items-start gap-2.5 rounded-md border border-primary bg-primary-soft p-3.5", className)}>
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="text-label font-semibold text-primary">{title}</p>
        {body ? <p className="text-meta text-foreground">{body}</p> : null}
      </div>
    </div>
  );
}
