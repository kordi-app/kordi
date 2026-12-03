import { POP_CHORDS, type AccompanimentLesson, type AccompanimentResult } from "./accompaniment";

export const readingStages = ["before", "after", "followup"] as const;
export type ReadingStage = typeof readingStages[number];
type Stage = ReadingStage | "practice";
export type ReadingAttempt = {
  stage: Stage;
  attemptId: string;
  startedAt: number;
  reviewAt: number;
  /** null while reserved, fewer than eight bars on a stopped check. */
  results: AccompanimentResult[] | null;
};

export type ReadingCommand = Pick<ReadingAttempt, "stage" | "attemptId" | "results"> & { timeZone: string };
export interface ReadingStore {
  read(): Promise<ReadingAttempt[]>;
  write(command: ReadingCommand): Promise<ReadingAttempt[]>;
}

type Chord = keyof typeof POP_CHORDS;
// Equal tempo, chord counts and directed transitions. Only the reading order changes.
const charts: Record<ReadingStage, Chord[]> = {
  before: ["C", "G", "Am", "F", "C", "F", "G", "C"],
  after: ["C", "F", "C", "G", "Am", "F", "G", "C"],
  followup: ["C", "F", "G", "Am", "F", "C", "G", "C"],
};

export function readingLesson(stage: ReadingStage): AccompanimentLesson {
  return { id: "pop8", style: "pop", bpm: 72, bars: charts[stage].map((name) => [POP_CHORDS[name]]) };
}

export function readingFocus(attempts: readonly ReadingAttempt[]) {
  const errors = new Map<string, { label: string; stage: ReadingStage; bar: number; weight: number; stages: Set<ReadingStage> }>();
  for (const stage of readingStages) {
    const record = attempts.find((a) => a.stage === stage);
    record?.results?.forEach((result, bar) => {
      if (bar === 0 || result === "onTime") return;
      const label = charts[stage][bar - 1] + " → " + charts[stage][bar];
      const entry = errors.get(label) ?? { label, stage, bar, weight: 0, stages: new Set<ReadingStage>() };
      entry.stages.add(stage);
      entry.weight += result === "tryAgain" ? 2 : 1;
      errors.set(label, entry);
    });
  }
  const [top] = Array.from(errors.values()).sort((a, b) => b.stages.size - a.stages.size || b.weight - a.weight);
  return top ?? { label: "G → Am", stage: "before" as const, bar: 2, stages: new Set<ReadingStage>() };
}

export function nextReadingStage(attempts: readonly ReadingAttempt[]): Stage | undefined {
  return (["before", "practice", "after", "followup"] as const)
    .find((stage) => !attempts.some((a) => a.stage === stage && a.results !== null));
}

/** Apply inside a single device transaction. Account attempts enforce these rules in MySQL. */
export function updateDeviceReading(records: ReadingAttempt[], cmd: ReadingCommand, now: Date): ReadingAttempt[] {
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const prior = records.find((a) => a.stage === cmd.stage);
  if (cmd.stage === "practice" && cmd.results?.length !== 2) throw Error("Incomplete practice");
  if (prior) {
    if (cmd.stage === "practice") return records;
    if (prior.attemptId !== cmd.attemptId) throw Error("Another first take exists");
    if (cmd.results === null) return records;
    if (prior.results !== null) {
      if (prior.results.join() === cmd.results.join()) return records;
      throw Error("First take already closed");
    }
    return records.map((a) => a === prior ? { ...a, results: cmd.results, reviewAt: midnight.getTime() } : a);
  }
  if (nextReadingStage(records) !== cmd.stage || (cmd.stage !== "practice" && cmd.results !== null)) throw Error("Unexpected stage");
  const after = records.find((a) => a.stage === "after");
  if (cmd.stage === "followup" && after && now.getTime() < after.reviewAt) throw Error("Follow-up is not due");
  return [...records, { stage: cmd.stage, attemptId: cmd.attemptId, results: cmd.results, startedAt: now.getTime(), reviewAt: midnight.getTime() }];
}
