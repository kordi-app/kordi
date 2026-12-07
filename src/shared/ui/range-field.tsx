"use client";

import { cn } from "@/shared/lib/utils";

export function RangeField({ label, value, min, max, step, onChange, unit, valueText, disabled, className }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  unit?: string;
  valueText?: string;
  disabled?: boolean;
  className?: string;
}) {
  const readableValue = valueText ?? (unit ? `${value}${unit}` : undefined);
  return <label data-slot="range-field" className={cn("grid min-w-0 grid-cols-[1fr_auto] items-center gap-x-2 text-xs font-medium text-foreground", className)}>
    {label}
    <span aria-hidden="true" className="font-mono tabular-nums text-muted-foreground">{readableValue ?? value}</span>
    <input className="col-span-2 h-8 w-full min-w-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 pointer-coarse:min-h-11"
      type="range" min={min} max={max} step={step} disabled={disabled} value={value}
      aria-valuetext={readableValue} onChange={(event) => onChange(event.currentTarget.valueAsNumber)} />
  </label>;
}
