import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium tracking-[0.06em] whitespace-nowrap uppercase transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/15 has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 aria-invalid:border-destructive aria-invalid:ring-destructive/15 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "border-primary/30 bg-primary/10 text-primary [a]:hover:bg-primary/15",
        secondary:
          "border-border/70 bg-secondary/70 text-secondary-foreground [a]:hover:bg-secondary",
        destructive:
          "border-danger/30 bg-danger/10 text-danger focus-visible:ring-danger/15 [a]:hover:bg-danger/15",
        outline:
          "border-border bg-transparent text-muted-foreground [a]:hover:border-primary/30 [a]:hover:text-primary",
        ghost:
          "border-transparent bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-accent-foreground",
        link: "border-transparent bg-transparent normal-case tracking-normal text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
