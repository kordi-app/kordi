import { validateChord } from "@kordi/music/chord-validator";

import { jazzLesson, jazzVerdict, parseJazzId, type JazzExercise, type JazzLessonId } from "./jazz-voicings";

type Style = "pop" | "jazz" | "rnb";
export const BEATS_PER_BAR = 4;

export interface AccompanimentChord {
  chord: string;
  bass: number;
  voicing: readonly number[];
  extension?: string;
  jazzTarget?: "form" | "free";
}

export interface ChordChange extends AccompanimentChord {
  /** Zero-based quarter-note offset within a 4/4 bar. */
  beat: 0 | 1 | 2 | 3;
}

export type AccompanimentBar = readonly [ChordChange, ...ChordChange[]];
export type BarRange = { first: number; last: number };

export interface AccompanimentLesson {
  id: Style | "pop8" | "jazz2" | JazzLessonId;
  jazz?: JazzExercise;
  melody?: readonly (readonly number[])[];
  style: Style;
  nextLesson?: AccompanimentLesson["id"];
  bpm: number;
  bars: readonly AccompanimentBar[];
}

const c: ChordChange = { beat: 0, chord: "C", bass: 36, voicing: [55, 60, 64] };
const g: ChordChange = { beat: 0, chord: "G", bass: 43, voicing: [55, 59, 62] };
const am: ChordChange = { beat: 0, chord: "Am", bass: 45, voicing: [57, 60, 64] };
const f: ChordChange = { beat: 0, chord: "F", bass: 41, voicing: [57, 60, 65] };
export const POP_CHORDS = { C: c, G: g, Am: am, F: f };

const dm7: ChordChange = { beat: 0, chord: "Dm7", bass: 38, voicing: [53, 60] };
const g7: ChordChange = { beat: 0, chord: "G7", bass: 43, voicing: [53, 59] };
const cMaj7: ChordChange = { beat: 0, chord: "Cmaj7", bass: 36, voicing: [52, 59] };

export const ACCOMPANIMENT_LESSONS: readonly AccompanimentLesson[] = [
  { id: "pop", style: "pop", nextLesson: "pop8", bpm: 64, bars: [[c], [g], [am], [f]] },
  { id: "jazz", style: "jazz", nextLesson: "jintro0", bpm: 80, bars: [[dm7], [g7], [cMaj7]] },
  {
    id: "rnb", style: "rnb", bpm: 72,
    bars: [
      [{ beat: 0, chord: "Fmaj7", extension: "Fmaj9", bass: 41, voicing: [57, 60, 64, 65] }],
      [{ beat: 0, chord: "Em7", extension: "Em9", bass: 40, voicing: [55, 59, 62, 64] }],
      [{ beat: 0, chord: "Dm7", extension: "Dm9", bass: 38, voicing: [53, 57, 60, 62] }],
      [{ beat: 0, chord: "Cmaj7", extension: "Cmaj9", bass: 36, voicing: [52, 55, 59, 60] }],
    ],
  },
  { id: "pop8", style: "pop", bpm: 72, bars: [[c], [am], [f], [g], [am], [f], [g], [c]] },
  {
    id: "jazz2", style: "jazz", bpm: 76,
    bars: [
      [dm7, { ...g7, beat: 2 }],
      [cMaj7],
      [{ beat: 0, chord: "Gm7", bass: 43, voicing: [53, 58] }, { beat: 2, chord: "C7", bass: 36, voicing: [52, 58] }],
      [{ beat: 0, chord: "Fmaj7", bass: 41, voicing: [52, 57] }],
    ],
  },
];

export function findAccompanimentLesson(id?: string) {
  const jazz = parseJazzId(id);
  return jazz ? jazzLesson(jazz.stage, jazz.key) : ACCOMPANIMENT_LESSONS.find(lesson => lesson.id === id);
}

export function chordAtBeat(bar: AccompanimentBar, beat: number) {
  return bar.findLast((change) => change.beat <= beat) ?? bar[0];
}

export function practiceTempo(bpm: number, range: BarRange | null) {
  return range ? Math.round(bpm * 0.8) : bpm;
}

export function practiceRange(bar: number, barCount: number): BarRange {
  const first = Math.max(0, bar - 1);
  return { first, last: Math.min(first + 1, barCount - 1) };
}

export type AccompanimentResult = "onTime" | "late" | "tryAgain";

export function gradeBar(chords: readonly AccompanimentResult[]): AccompanimentResult {
  if (chords.length === 0 || chords.includes("tryAgain")) return "tryAgain";
  return chords.includes("late") ? "late" : "onTime";
}

export function matchesAccompaniment(bar: AccompanimentChord, notes: readonly number[]) {
  if (bar.jazzTarget || bar.voicing.length === 2) return jazzVerdict(bar, notes) === "correct";
  const midi = [...notes];
  return validateChord(bar.chord, midi) || Boolean(bar.extension && validateChord(bar.extension, midi));
}
