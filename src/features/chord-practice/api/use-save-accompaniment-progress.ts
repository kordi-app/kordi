"use client";

import type { AccompanimentResult } from "@kordi/practice/accompaniment";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { accompanimentProgressQuery, type AccompanimentProgress } from "@/entities/accompaniment";
import { bffClient, type ApiSchema } from "@/shared/api";

type Submission = ApiSchema<"AccompanimentProgressRequest">;
type PracticeAttempt = Omit<Submission, "results"> & { results: readonly AccompanimentResult[] };

const BAR_RESULT = {
  onTime: "ON_TIME",
  late: "LATE",
  tryAgain: "MISSED",
} as const;

export function useSaveAccompanimentProgress(userId: number | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ lesson, mode, results }: PracticeAttempt) => {
      const submission: Submission = { lesson, mode, results: results.map((result) => BAR_RESULT[result]) };
      return bffClient.put("accompaniment/progress", { json: submission, retry: 0 }).json<AccompanimentProgress>();
    },
    onSuccess: () => {
      if (userId !== undefined) {
        void queryClient.invalidateQueries({ queryKey: accompanimentProgressQuery(userId).queryKey });
      }
    },
  });
}
