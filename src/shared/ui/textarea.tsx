import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/utils";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea
    data-slot="textarea"
    className={cn(
      "w-full min-w-0 rounded-control border border-input bg-transparent px-3 py-2 text-base leading-relaxed outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:bg-input/30 disabled:opacity-70 aria-invalid:border-destructive md:text-sm dark:bg-input/30",
      className,
    )}
    {...props}
  />;
}
