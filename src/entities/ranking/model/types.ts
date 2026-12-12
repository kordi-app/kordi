import type { ApiSchema } from "@/shared/api";

export type RankingEntry = ApiSchema<"RankingResponse">;

export type RankingDifficulty = ApiSchema<"Difficulty">;

/** Everyone (public), or me and my accepted friends (signed in). */
export type RankingScope = ApiSchema<"RankingScope">;
