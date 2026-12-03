"use client";

import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { openHref, tabName, type DevUserKey } from "../roles";

/**
 * Opens a page as a test user in that user's own tab. A plain <a>: next/link would prefetch the sign-in route, and
 * the tab keeps its name only when the opener is not cut off (no rel="noopener").
 */
export function OpenLink({
  user,
  port,
  step,
  page,
  student,
  className,
  size = "sm",
  children,
}: {
  user: DevUserKey;
  port: string;
  step?: string;
  page?: string;
  student?: string;
  className?: string;
  size?: "sm" | "default";
  children: React.ReactNode;
}) {
  const target = { ...(step && { step }), ...(page && { page }), ...(student && { student }) };
  return (
    <Button asChild variant="outline" size={size} className={className}>
      <a href={openHref(user, port, target)} target={tabName(user)} rel="opener">
        {children}
        <ExternalLink aria-hidden className="text-muted-foreground" />
      </a>
    </Button>
  );
}
