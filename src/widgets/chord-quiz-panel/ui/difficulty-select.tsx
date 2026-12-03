"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui/button";
import type { QuizDifficulty } from "@/entities/chord-quiz";

interface DifficultySelectProps {
  onSelect: (difficulty: QuizDifficulty) => void;
  isLoading?: boolean;
}

const DIFFICULTIES: {
  value: QuizDifficulty;
  key: string;
  examples: string;
}[] = [
  { value: "EASY", key: "easy", examples: "C · Am · G7" },
  { value: "MEDIUM", key: "medium", examples: "CM7 · Dsus4 · Am9" },
  { value: "HARD", key: "hard", examples: "G7♭9 · Dm11 · C13" },
];

export function DifficultySelect({
  onSelect,
  isLoading,
}: DifficultySelectProps) {
  const t = useTranslations("chordQuiz");

  return (
    <div className="@container space-y-4">
      <div>
        <h2 className="text-t5 font-semibold text-foreground">{t("selectDifficulty")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("instructions")}</p>
      </div>
      <div className="grid gap-2 @min-[36rem]:grid-cols-3 @min-[36rem]:gap-3">
        {DIFFICULTIES.map(({ value, key, examples }) => (
          <Button key={value} variant="outline" disabled={isLoading} onClick={() => onSelect(value)}
            className="h-auto min-h-16 w-full justify-between gap-2 px-4 py-3 text-start">
            <span>
              <span className="block text-base font-semibold">{t(key)}</span>
              <span className="block text-sm font-normal text-muted-foreground">{examples}</span>
            </span>
            <ChevronRight aria-hidden="true" />
          </Button>
        ))}
      </div>
      {isLoading && <p role="status" className="text-sm text-muted-foreground">{t("loading")}</p>}
    </div>
  );
}
