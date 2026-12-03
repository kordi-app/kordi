import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { cn } from "@/shared/lib/utils";
import styles from "./accompaniment-screen.module.css";

export function LessonSetting<Value extends string | number>({ label, value, options, onChange, className }: {
  label: string;
  value: Value;
  options: readonly { value: Value; label: string; detail?: string }[];
  onChange: (value: Value) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn(styles.setting, className)}>
      <label id={id + "-label"} htmlFor={id}>{label}</label>
      <DropdownMenu>
        <DropdownMenuTrigger id={id} aria-labelledby={id + "-label " + id + "-value"}
          render={<Button variant="outline" className="h-11 w-full min-w-0 justify-between gap-1 px-2.5" />}>
          <span id={id + "-value"} className="truncate">{options.find(option => option.value === value)?.label}</span>
          <ChevronDown aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent aria-labelledby={id + "-label"}>
          <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
            {options.map(option => (
              <DropdownMenuRadioItem key={option.value} value={option.value} label={option.label} className="min-h-9 pointer-coarse:min-h-11">
                {option.label}
                {option.detail && <span className="ms-auto text-xs text-muted-foreground">{option.detail}</span>}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
