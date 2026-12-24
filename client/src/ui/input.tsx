import * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground bg-input h-14 w-full min-w-0 rounded-full px-5 text-base transition-shadow outline-none disabled:pointer-events-none disabled:opacity-50",
        "focus-visible:ring-ring/50 aria-invalid:ring-destructive/50 focus-visible:ring-3",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
