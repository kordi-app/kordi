"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib/utils";
import type { AnswerFeedback } from "@/shared/lib/music";

interface QuizFeedbackOverlayProps {
  feedback: AnswerFeedback;
}

export function QuizFeedbackOverlay({ feedback }: QuizFeedbackOverlayProps) {
  const t = useTranslations("chordQuiz");
  const correct = feedback === "correct";

  return (
    <>
      <span role="status" className="sr-only">{feedback ? t(feedback) : ""}</span>
      {/* SidebarInset is the positioning container, outside the quiz scroll area. */}
      {feedback && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-50 grid place-items-center">
          <span
            key={feedback}
            className={cn(
              "select-none text-[clamp(7rem,22vmin,13rem)] font-black leading-none",
              "[-webkit-text-stroke:2px_var(--background)] drop-shadow-lg",
              correct
                ? "text-success motion-safe:animate-[feedback-pop_0.3s_ease-out]"
                : "text-destructive motion-safe:animate-[feedback-shake_0.3s_ease-out]",
            )}
          >
            {correct ? "O" : "X"}
          </span>
        </div>
      )}
    </>
  );
}
