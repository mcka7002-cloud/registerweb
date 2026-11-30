import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

/**
 * RW Button (Figma page 09, node 184:44).
 * - default = Primary: one per page, the main action.
 * - outline = Secondary, secondary = Quiet: other choices.
 * - danger = Danger: reject / cancel (red outline). `destructive` is the filled red for a confirm step inside a dialog.
 * Sizes: lg = L (52 px, 16 px text, radius 14), default = M (40 px, 14 px text, radius 10).
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-40 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-press",
        destructive: "bg-primary text-primary-foreground hover:bg-primary-press",
        danger: "border border-primary bg-card text-primary hover:bg-primary-soft",
        outline: "border border-border bg-card text-foreground hover:bg-muted",
        secondary: "bg-secondary text-secondary-foreground hover:bg-[#ebe2de]",
        ghost: "text-foreground hover:bg-muted",
        link: "text-primary underline-offset-4 hover:underline",
        "destructive-soft": "bg-primary-soft text-primary-press hover:bg-[#f6d9d5]",
      },
      size: {
        default: "min-h-10 rounded-sm px-4 py-2 text-meta has-[>svg]:px-3.5",
        xs: "min-h-7 gap-1 rounded-[8px] px-2.5 text-help has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3.5",
        sm: "min-h-9 gap-1.5 rounded-sm px-3 text-meta has-[>svg]:px-2.5",
        lg: "min-h-13 rounded-lg px-6 py-3 text-body has-[>svg]:px-5 [&_svg:not([class*='size-'])]:size-5",
        icon: "size-10 rounded-sm",
        "icon-xs": "size-7 rounded-[8px] [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-9 rounded-sm",
        "icon-lg": "size-11 rounded-md [&_svg:not([class*='size-'])]:size-[22px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
