"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib/utils";

interface QuizProgressProps {
  currentIndex: number;
  totalCount: number;
  timeLeft: number;
  /** the question's full time (from the quiz session) */
  timePerQuestionMs: number;
  totalScore: number;
}

export function QuizProgress({
  currentIndex,
  totalCount,
  timeLeft,
  timePerQuestionMs,
  totalScore,
}: QuizProgressProps) {
  const t = useTranslations("chordQuiz");
  const seconds = Math.ceil(timeLeft / 1000);
  const progress = timePerQuestionMs > 0 ? (timeLeft / timePerQuestionMs) * 100 : 0;

  return (
    <div className="flex w-full flex-col gap-2">
      {/* Question number + Time + Score */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-2">
        <span className="text-xs font-semibold uppercase tracking-widest opacity-70 tabular-nums">
          {t("question")} {currentIndex + 1}/{totalCount}
        </span>
        <span role="timer" aria-label={t("timeLeft")}
          className={cn(
            "font-heading text-xl sm:text-2xl font-semibold tabular-nums leading-none text-foreground",
            seconds <= 2 && "motion-safe:animate-pulse",
          )}
        >
          {t("seconds", { seconds })}
        </span>

        <span className="text-end text-xs font-semibold uppercase tracking-widest text-foreground tabular-nums">
          {t("totalScore")}: {totalScore}
        </span>
      </div>

      {/* Timer bar */}
      <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full border border-border bg-card">
        <div
          className="h-full bg-primary transition-all duration-100"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
