"use client";

import { ChoiceField } from "@/shared/ui/choice-field";
import { ALL_KEYS, type KeySignature } from "@/shared/lib/music";
const AUTO = "auto";

interface KeySelectProps {
  value: KeySignature | null;
  onChange: (key: KeySignature | null) => void;
  label: string;
  autoLabel: string;
}

export function KeySelect({ value, onChange, label, autoLabel }: KeySelectProps) {
  return (
    <ChoiceField label={label} inline className="gap-1.5" triggerClassName="w-[5.25rem] px-1.5 text-xs"
      value={value?.name ?? AUTO}
      options={[{ value: AUTO, label: autoLabel }, ...ALL_KEYS.map(key => ({ value: key.name, label: key.name }))]}
      onChange={name => onChange(ALL_KEYS.find(key => key.name === name) ?? null)}
    />
  );
}
