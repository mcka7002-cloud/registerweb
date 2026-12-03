"use client";

import { Button } from "@/components/ui/button";

/** "พิมพ์" on the receipt page (Figma D6: Primary L, no icon). The browser's print dialog can also save a PDF. */
export function PrintReceiptButton({ label }: { label: string }) {
  return (
    <Button size="lg" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
