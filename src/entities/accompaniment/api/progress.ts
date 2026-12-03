import { queryOptions } from "@tanstack/react-query";
import { bffClient, type ApiSchema } from "@/shared/api";

export type AccompanimentProgress = ApiSchema<"AccompanimentProgressResponse">;
export type AccompanimentProgressSubmission = ApiSchema<"AccompanimentProgressRequest">;

export const accompanimentProgressQuery = (userId: number) =>
  queryOptions({
    queryKey: ["accompaniment", "progress", userId] as const,
    queryFn: () => bffClient.get("accompaniment/progress").json<AccompanimentProgress[]>(),
  });

export function saveAccompanimentProgress(submission: AccompanimentProgressSubmission) {
  return bffClient
    .put("accompaniment/progress", { json: submission, retry: 0 })
    .json<AccompanimentProgress>();
}
