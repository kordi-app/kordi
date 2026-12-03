"use client";

import { ensureAudioStarted } from "@/shared/lib/audio";
import { useAccompaniment as useSharedAccompaniment } from "@kordi/practice/use-accompaniment";

export function useAccompaniment(
  lesson: Parameters<typeof useSharedAccompaniment>[0],
  notes: Parameters<typeof useSharedAccompaniment>[1],
  onComplete?: Parameters<typeof useSharedAccompaniment>[3],
) {
  return useSharedAccompaniment(lesson, notes, ensureAudioStarted, onComplete);
}
