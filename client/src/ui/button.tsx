import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "font-display focus-visible:ring-ring/50 inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap transition outline-none focus-visible:ring-4 active:translate-y-1 active:shadow-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-key hover:bg-[#4678cf]",
        secondary:
          "bg-secondary text-secondary-foreground shadow-soft hover:bg-accent",
        ghost: "hover:bg-accent",
      },
      size: {
        default: "h-12 rounded-2xl px-5 text-base",
        lg: "h-16 rounded-[1.375rem] px-6 text-[1.375rem]",
        chip: "h-14 rounded-[1.25rem] px-4 text-[1.0625rem]",
        icon: "size-12 rounded-2xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return (
    <button
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button };
