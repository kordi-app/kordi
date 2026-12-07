"use client";

import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/utils";

/** An always-visible, single-selection list with native keyboard and touch behavior. */
export function ListBox({ className, value, onValueChange, placeholder, children, size = 7, ...props }:
  Omit<ComponentProps<"select">, "defaultValue" | "multiple" | "onChange" | "value"> & {
    value?: string;
    onValueChange: (value: string) => void;
    placeholder: string;
  }) {
  return <select {...props} data-slot="list-box" size={Math.max(2, size)} value={value ?? ""}
    onChange={(event) => onValueChange(event.currentTarget.value)}
    className={cn("w-full min-w-0 rounded-control border border-input bg-card px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50", className)}>
    <option value="" disabled hidden>{placeholder}</option>
    {children}
  </select>;
}
