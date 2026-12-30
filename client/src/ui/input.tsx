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

/** 이름이 위에 붙은 입력 칸 */
function LabeledInput({
  label,
  ...props
}: React.ComponentProps<"input"> & { label: string }) {
  return (
    <label className="text-muted-foreground flex flex-col gap-1.5 text-sm font-medium">
      <span className="px-2">{label}</span>
      <Input {...props} className="text-foreground font-normal" />
    </label>
  );
}

export { Input, LabeledInput };
