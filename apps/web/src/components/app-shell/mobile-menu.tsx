"use client";

import { useState } from "react";
import { Menu, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog as DialogPrimitive } from "radix-ui";
import { BrandLogo } from "@/components/brand";
import type { Role } from "@/lib/auth";
import type { CountKey } from "./nav-config";
import { SidebarNav } from "./sidebar-nav";

/**
 * Staff menu on phones and tablets (< lg): the desktop sidebar in a left sheet. Not drawn in Figma; it keeps every
 * staff page reachable on a phone (teachers' tab bar only has three).
 */
export function MobileMenu({
  role,
  counts,
  footer,
}: {
  role: Role;
  counts: Partial<Record<CountKey, number>>;
  footer: React.ReactNode;
}) {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);
  const total = (counts.registrations ?? 0) + (counts.payments ?? 0) + (counts.followUp ?? 0);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger
        className="relative flex size-11 items-center justify-center rounded-md text-foreground hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
        aria-label={t("openMenu")}
      >
        <Menu className="size-[22px]" aria-hidden />
        {total > 0 ? <span aria-hidden className="absolute top-2 right-2 size-2 rounded-full bg-primary" /> : null}
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/45 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] flex-col gap-6 overflow-y-auto border-r bg-card px-4 py-6 outline-none data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:animate-in data-[state=open]:slide-in-from-left">
          <div className="flex items-center justify-between px-3">
            <BrandLogo alt="" className="h-[43px]" />
            <DialogPrimitive.Close
              className="flex size-11 items-center justify-center rounded-md hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
              aria-label={t("closeMenu")}
            >
              <XIcon className="size-5" aria-hidden />
            </DialogPrimitive.Close>
          </div>
          <DialogPrimitive.Title className="sr-only">{t("mainNav")}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{t("menuDescription")}</DialogPrimitive.Description>
          <SidebarNav role={role} counts={counts} onNavigate={() => setOpen(false)} />
          <div className="mt-auto">{footer}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
