import * as React from "react";
import { cn } from "cn";

function Select({
  className,
  size = "default",
  children,
  ...props
}: Omit<React.ComponentProps<"select">, "size"> & {
  size?: "sm" | "default";
}) {
  return (
    <select
      data-slot="select"
      data-size={size}
      className={cn(
        "w-full min-w-0 rounded-lg border border-input bg-background px-3 py-0 text-sm leading-normal text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-9 data-[size=sm]:h-8 data-[size=sm]:px-2.5 data-[size=sm]:text-xs",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export { Select };
