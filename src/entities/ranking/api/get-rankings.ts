import { bffClient, publicApiClient, unwrap, type ApiEnvelope } from "@/shared/api";
import type { CourseRankingEntry, RankedCourse, RankingDifficulty, RankingEntry, RankingScope } from "../model/types";

/** Friends boards use the session-aware BFF. Public boards receive Spring's response envelope. */
function fetchRanking<Entry>(
  path: string,
  filter: Record<string, string>,
  scope: RankingScope,
): Promise<Entry[]> {
  if (scope === "FRIENDS") {
    return bffClient.get(path, { searchParams: { ...filter, scope } }).json<Entry[]>();
  }
  return publicApiClient.get(path, { searchParams: filter }).json<ApiEnvelope<Entry[]>>().then(unwrap);
}

export function getRankings(difficulty: RankingDifficulty, scope: RankingScope = "ALL") {
  return fetchRanking<RankingEntry>("rankings", { difficulty }, scope);
}

export function getCourseRankings(course: RankedCourse, scope: RankingScope = "ALL") {
  return fetchRanking<CourseRankingEntry>("course-rankings", { course }, scope);
}
