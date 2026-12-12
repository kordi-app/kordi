import { queryOptions } from "@tanstack/react-query";
import { getRankings } from "./get-rankings";
import type { RankingDifficulty, RankingScope } from "../model/types";

export const rankingQueries = {
  list: (difficulty: RankingDifficulty, scope: RankingScope = "ALL") =>
    queryOptions({
      queryKey: ["ranking", difficulty, scope],
      queryFn: () => getRankings(difficulty, scope),
      staleTime: 30 * 1000,
    }),
};
