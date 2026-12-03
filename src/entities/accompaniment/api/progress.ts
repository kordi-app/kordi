import { queryOptions } from "@tanstack/react-query";
import { bffClient, type ApiSchema } from "@/shared/api";

export type AccompanimentProgress = ApiSchema<"AccompanimentProgressResponse">;

export const getAccompanimentProgress = () => bffClient.get("accompaniment/progress").json<AccompanimentProgress[]>();

export const accompanimentProgressQuery = (userId: number) =>
  queryOptions({
    queryKey: ["accompaniment", "progress", userId] as const,
    queryFn: getAccompanimentProgress,
  });

export function getPopReadingAttempts() {
  return bffClient.get("accompaniment/pop-reading").json<ApiSchema<"PopReadingAttempt">[]>();
}
