import type * as React from "react";
import { cn } from "@/lib/utils";
export function Button({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"button"> & {
  variant?: "default" | "outline" | "ghost";
}) {
  return (
    <button
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
        variant === "default" && "bg-primary text-white hover:opacity-90",
        variant === "outline" &&
          "border border-border bg-surface text-foreground hover:bg-background",
        variant === "ghost" && "text-muted hover:bg-background",
        className,
      )}
      {...props}
    />
  );
}
