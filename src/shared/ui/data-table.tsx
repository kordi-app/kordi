import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/utils";

export function DataTable({ className, ...props }: ComponentProps<"table">) {
  return <table className={cn("w-full border-collapse", className)} {...props} />;
}

/** A labeled, keyboard-scrollable region that keeps wide tables within the page. */
export function DataTableScroll({ label, className, ...props }: ComponentProps<"div"> & { label: string }) {
  return <div {...props} role="region" aria-label={label} tabIndex={0}
    className={cn("max-w-full overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring", className)} />;
}
