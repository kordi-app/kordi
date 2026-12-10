import { bffClient, type ApiSchema } from "@/shared/api";
import type { ReviewResult } from "@/entities/chord-review";

/** Record how each chord went in review mode; the server moves it along its review schedule. */
export function postReviewResults({
  attemptId, results,
}: ApiSchema<"ReviewResultRequest"> & { attemptId: string }): Promise<ReviewResult> {
  return bffClient.post("review/results", { searchParams: { attemptId }, json: { results } }).json<ReviewResult>();
}
