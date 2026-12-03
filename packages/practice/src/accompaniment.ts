import { validateChord } from "@kordi/music/chord-validator";

type Style = "pop" | "jazz" | "rnb";

export interface AccompanimentBar {
  chord: string;
  bass: number;
  voicing: readonly number[];
  extension?: string;
}

export interface AccompanimentLesson {
  id: Style;
  bpm: number;
  bars: readonly AccompanimentBar[];
}

export const ACCOMPANIMENT_LESSONS: readonly AccompanimentLesson[] = [
  {
    id: "pop",
    bpm: 64,
    bars: [
      { chord: "C", bass: 36, voicing: [55, 60, 64] },
      { chord: "G", bass: 43, voicing: [55, 59, 62] },
      { chord: "Am", bass: 45, voicing: [57, 60, 64] },
      { chord: "F", bass: 41, voicing: [57, 60, 65] },
    ],
  },
  {
    id: "jazz",
    bpm: 80,
    bars: [
      { chord: "Dm7", bass: 38, voicing: [53, 60] },
      { chord: "G7", bass: 43, voicing: [53, 59] },
      { chord: "Cmaj7", bass: 36, voicing: [52, 59] },
    ],
  },
  {
    id: "rnb",
    bpm: 72,
    bars: [
      { chord: "Fmaj7", extension: "Fmaj9", bass: 41, voicing: [57, 60, 64, 65] },
      { chord: "Em7", extension: "Em9", bass: 40, voicing: [55, 59, 62, 64] },
      { chord: "Dm7", extension: "Dm9", bass: 38, voicing: [53, 57, 60, 62] },
      { chord: "Cmaj7", extension: "Cmaj9", bass: 36, voicing: [52, 55, 59, 60] },
    ],
  },
];

export type AccompanimentResult = "onTime" | "late" | "tryAgain";

export function matchesAccompaniment(bar: AccompanimentBar, notes: readonly number[]) {
  const midi = [...notes];
  if (validateChord(bar.chord, midi) || (bar.extension && validateChord(bar.extension, midi))) return true;
  if (bar.voicing.length !== 2) return false;

  // The backing supplies the root in the jazz shell-voicing exercise.
  const shell = bar.voicing.map((note) => note % 12);
  const played = new Set(notes.map((note) => note % 12));
  played.delete(bar.bass % 12);
  return played.size === shell.length && shell.every((note) => played.has(note));
}
