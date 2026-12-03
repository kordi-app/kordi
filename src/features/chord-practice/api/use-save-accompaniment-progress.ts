"use client";

import { parseJazzId, jazzLessonId } from "@kordi/practice/jazz-voicings";
import { popSteps, type PopResult, type PopRoadmapStore } from "@kordi/practice/pop-roadmap";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { accompanimentProgressQuery, getAccompanimentProgress, saveDeviceJazzLesson, type AccompanimentProgress } from "@/entities/accompaniment";
import { bffClient, type ApiSchema } from "@/shared/api";

type Submission = ApiSchema<"AccompanimentProgressRequest">;
type PracticeAttempt = Omit<Submission, "results"> & { results: readonly PopResult[] };

const BAR_RESULT = {
  matched: "MATCHED",
  onTime: "ON_TIME",
  late: "LATE",
  tryAgain: "MISSED",
} as const;

function saveProgress({ lesson, mode, results }: PracticeAttempt) {
  const submission: Submission = { lesson, mode, results: results.map(result => BAR_RESULT[result]) };
  return bffClient.put("accompaniment/progress", { json: submission, retry: 0 }).json<AccompanimentProgress>();
}

export const accountRoadmapStore: PopRoadmapStore = {
  async read() {
    const rows = await getAccompanimentProgress();
    return popSteps.filter(step => rows.some(row => row.lesson === step &&
      row.mode === (step === "popchart" ? "play" : "guided") &&
      (step === "popshape" ? row.bestMatched === 2 : row.bestMatched === 4 && row.bestOnTime >= 3)));
  },
  async complete(lesson, results) {
    await saveProgress({ lesson, mode: lesson === "popchart" ? "play" : "guided", results });
  },
};

export function useSaveAccompanimentProgress(userId: number | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (attempt: PracticeAttempt) => {
      if (userId !== undefined) return saveProgress(attempt);
      const jazz = parseJazzId(attempt.lesson);
      if (jazz && attempt.results.every(result => result !== "tryAgain")) {
        saveDeviceJazzLesson(jazzLessonId(jazz.stage, jazz.key));
      }
    },
    onSuccess: () => {
      if (userId !== undefined) {
        void queryClient.invalidateQueries({ queryKey: accompanimentProgressQuery(userId).queryKey });
      } else {
        void queryClient.invalidateQueries({ queryKey: ["jazz", "device"] });
      }
    },
  });
}
