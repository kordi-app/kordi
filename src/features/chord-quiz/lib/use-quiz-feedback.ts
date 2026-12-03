"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import {
  playCorrectSound,
  playIncorrectSound,
  playTimeoutSound,
} from "@/shared/lib/audio";
import type { AnswerFeedback } from "@/shared/lib/music";

const FEEDBACK_DURATION_MS = 500;

export function useQuizFeedback() {
  const [feedbackState, setFeedbackState] = useState<AnswerFeedback>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const clearTimer = useCallback(() => clearTimeout(timerRef.current), []);
  useEffect(() => clearTimer, [clearTimer]);

  const showCorrect = useCallback(() => {
    clearTimer();
    playCorrectSound();
    setFeedbackState("correct");
    timerRef.current = setTimeout(() => setFeedbackState(null), FEEDBACK_DURATION_MS);
  }, [clearTimer]);

  const showIncorrect = useCallback(() => {
    clearTimer();
    playIncorrectSound();
    setFeedbackState("incorrect");
    timerRef.current = setTimeout(() => setFeedbackState(null), FEEDBACK_DURATION_MS);
  }, [clearTimer]);

  const showTimeout = useCallback(() => {
    clearTimer();
    playTimeoutSound();
    setFeedbackState("timeout");
    timerRef.current = setTimeout(() => setFeedbackState(null), FEEDBACK_DURATION_MS);
  }, [clearTimer]);

  return { feedbackState, showCorrect, showIncorrect, showTimeout };
}
