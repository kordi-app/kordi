import type { ReadingStore } from "@kordi/practice/pop-reading";
import { getPopReadingAttempts } from "@/entities/accompaniment";
import { bffClient, type ApiSchema } from "@/shared/api";

const endpoint = "accompaniment/pop-reading";
export const accountReadingStore: ReadingStore = {
  read: getPopReadingAttempts,
  write: (command) => bffClient.put(endpoint, { json: command satisfies ApiSchema<"PopReadingCommand"> }).json<ApiSchema<"PopReadingAttempt">[]>(),
};
