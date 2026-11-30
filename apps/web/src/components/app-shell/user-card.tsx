import { SignOutButton } from "@/components/sign-out-button";
import { initialOf } from "./initial";

/** Sidebar footer (Figma D1/D5): ink avatar with the initial, name SemiBold 15, role 14, log-out icon. */
export function UserCard({ name, subtitle }: { name: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-3 border-t pt-4 pl-2">
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground font-semibold text-primary-foreground">
        {initialOf(name)}
      </span>
      <div className="min-w-0 flex-1 leading-normal">
        <p className="truncate text-label font-semibold">{name}</p>
        <p className="truncate text-meta text-muted-foreground">{subtitle}</p>
      </div>
      <SignOutButton variant="icon" />
    </div>
  );
}
