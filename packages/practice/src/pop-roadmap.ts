import { POP_CHORDS, type AccompanimentLesson, type AccompanimentResult } from "./accompaniment";

export const popSteps = ["popshape", "poppulse", "popchart"] as const;
export type PopStep = (typeof popSteps)[number];
export type PopResult = AccompanimentResult | "matched";
export interface PopRoadmapStore {
  read(): Promise<PopStep[]>;
  complete(step: PopStep, results: readonly PopResult[]): Promise<void>;
}

export function passedPopStep(step: PopStep, results: readonly PopResult[]) {
  if (step === "popshape") return results.length === 2 && results.every(r => r === "matched");
  return results.length === 4 && results.every(r => r === "onTime" || r === "late") &&
    results.filter(r => r === "onTime").length >= 3;
}

export const popShapes = [
  { ...POP_CHORDS.C, voicing: [48, 52, 55] },
  { ...POP_CHORDS.Am, voicing: [57, 60, 64] },
] as const;

// The reading task always differs from the alternating guided exercise.
const readingCharts = [[0, 0, 1, 1], [0, 1, 1, 0], [1, 1, 0, 0], [1, 0, 0, 1]] as const;

export function nextPopChart(previous?: number) {
  if (previous === undefined) return Math.floor(Math.random() * readingCharts.length);
  return (previous + 1 + Math.floor(Math.random() * (readingCharts.length - 1))) % readingCharts.length;
}

export function popRoadmapLesson(step: "poppulse" | "popchart", chart: number): AccompanimentLesson {
  const order = step === "poppulse" ? [0, 1, 0, 1] : readingCharts[chart];
  return { id: "pop", style: "pop", bpm: 64, bars: order.map(index => [popShapes[index]]) };
}
