"use client";

import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { cn } from "@/shared/lib/utils";

type Option<Value> = { value: Value; label: string; detail?: string; disabled?: boolean };
type OptionGroup<Value> = { label: string; options: readonly Option<Value>[] };

export function ChoiceField<Value extends string | number>({ label, value, options, onChange, className, triggerClassName, inline = false, disabled = false }: {
  label: string;
  value: Value;
  options: readonly (Option<Value> | OptionGroup<Value>)[];
  onChange: (value: Value) => void;
  className?: string;
  triggerClassName?: string;
  inline?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const selected = options.flatMap((entry) => "options" in entry ? entry.options : [entry]).find((option) => option.value === value);

  function item(option: Option<Value>) {
    return <DropdownMenuRadioItem key={option.value} value={option.value} disabled={option.disabled} label={option.label} className="min-h-9 pointer-coarse:min-h-11">
      {option.label}
      {option.detail && <span className="ms-auto text-xs text-muted-foreground">{option.detail}</span>}
    </DropdownMenuRadioItem>;
  }

  return (
    <div className={cn("min-w-0 text-xs text-muted-foreground", inline ? "inline-flex shrink-0 items-center gap-2" : "grid gap-1", className)}>
      <label id={id + "-label"} htmlFor={id} className={inline ? "shrink-0 whitespace-nowrap" : undefined}>{label}</label>
      <DropdownMenu>
        <DropdownMenuTrigger disabled={disabled} id={id} aria-labelledby={id + "-label " + id + "-value"}
          render={<Button variant="outline" size={inline ? "sm" : "default"}
            className={cn("min-w-0 justify-between gap-1 px-2.5", inline ? "min-w-16 pointer-coarse:min-h-11" : "h-11 w-full", triggerClassName)} />}>
          <span id={id + "-value"} className="truncate">{selected?.label}</span>
          <ChevronDown aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent aria-labelledby={id + "-label"} className={inline ? "max-h-[min(15rem,var(--available-height))]" : undefined}>
          <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
            {options.map((entry) => "options" in entry ? (
              <DropdownMenuGroup key={entry.label}>
                <DropdownMenuLabel>{entry.label}</DropdownMenuLabel>
                {entry.options.map(item)}
              </DropdownMenuGroup>
            ) : item(entry))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
