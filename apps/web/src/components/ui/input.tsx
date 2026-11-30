import * as React from "react"
import { cn } from "@/lib/utils"

/** RW Field box (Figma page 09, node 184:70): 48 px high, radius 12, 16 px text; invalid = 1.5 px red border. */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-md border border-input bg-card px-3.5 text-body text-foreground transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-8 file:border-0 file:bg-transparent file:text-meta file:font-medium file:text-foreground placeholder:text-subtle-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30",
        "aria-invalid:border-[1.5px] aria-invalid:border-primary",
        className
      )}
      {...props}
    />
  )
}

export { Input }
