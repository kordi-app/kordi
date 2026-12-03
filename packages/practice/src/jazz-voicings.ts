import { validateChord } from "@kordi/music/chord-validator";
import { isBlackKey } from "@kordi/music/note-utils";
import { NOTE_INDEX } from "@kordi/music/note-names";
import type { AccompanimentBar, AccompanimentChord, AccompanimentLesson, ChordChange } from "./accompaniment";

export const jazzStages = ["intro", "a", "b", "long", "short"] as const;
export type JazzStage = (typeof jazzStages)[number];
export type JazzLessonId = `j${JazzStage}${number}`;
export type JazzExercise = { stage: JazzStage; key: number };
export type JazzVerdict = "correct" | "form" | "tension" | "wrong" | "partial";

// Circle of fourths. Scale spellings keep e.g. Cb in Gb major and A# in B major.
const scales = [
  "C D E F G A B", "F G A Bb C D E", "Bb C D Eb F G A", "Eb F G Ab Bb C D",
  "Ab Bb C Db Eb F G", "Db Eb F Gb Ab Bb C", "Gb Ab Bb Cb Db Eb F",
  "B C# D# E F# G# A#", "E F# G# A B C# D#", "A B C# D E F# G#",
  "D E F# G A B C#", "G A B C D E F#",
].map(scale => scale.split(" "));
export const jazzKeys = scales.map(scale => scale[0]);

export function jazzNote(key: number, midi: number) {
  const degree = [0, 2, 4, 5, 7, 9, 11].indexOf((midi - NOTE_INDEX[jazzKeys[key]] + 120) % 12);
  return scales[key][degree];
}

export function jazzVoicingLabels(key: number, change: AccompanimentChord) {
  const notes = change.voicing.map(n => jazzNote(key, n));
  return { chord: change.extension ?? change.chord, bottom: notes[0], notes: notes.join(" · ") };
}

export function jazzKeyboardRange(lesson: AccompanimentLesson) {
  if (!lesson.jazz || lesson.jazz.stage === "long" || lesson.jazz.stage === "short") return {};
  const notes = lesson.bars.flatMap(measure => measure.flatMap(change => change.voicing));
  const low = Math.min(...notes);
  const high = Math.max(...notes);
  return { startMidi: low - Number(isBlackKey(low)), endMidi: high + Number(isBlackKey(high)) };
}

export function parseJazzId(id: string | undefined): JazzExercise | undefined {
  const match = /^j(intro|a|b|long|short)([0-9]|1[01])$/.exec(id ?? "");
  return match ? { stage: match[1] as JazzStage, key: Number(match[2]) } : undefined;
}

export function accompanimentTitle(id: string, t: (key: string, values?: Record<string, string>) => string) {
  const jazz = parseJazzId(id);
  return jazz ? t("jazzCourse.title", { name: t("jazzCourse." + jazz.stage), key: jazzKeys[jazz.key] })
    : t("lessons." + id + ".title");
}

export function jazzLessonId(stage: JazzStage, key: number): JazzLessonId { return `j${stage}${key}`; }

const shapes = {
  a: [[53, 57, 60, 64], [53, 57, 59, 64], [52, 55, 59, 62]],
  b: [[60, 64, 65, 69], [59, 64, 65, 69], [59, 62, 64, 67]],
} as const;

export function jazzLesson(stage: JazzStage, key: number): AccompanimentLesson {
  const scale = scales[key];
  const form = stage === "b" ? "b" : "a";
  const offset = (NOTE_INDEX[scale[0]] + 6) % 12 - 6;
  const shift = form === "a" && 52 + offset < 48 ? offset + 12 : offset;
  const song = stage === "long" || stage === "short";
  const tones = shapes[form];
  const changes: ChordChange[] = [1, 4, 0].map((degree, i) => {
    const extension = scale[degree] + ["m9", "13", "maj9"][i];
    return {
      chord: scale[degree] + ["m7", "7", "maj7"][i], extension,
      beat: 0, bass: 36 + NOTE_INDEX[scale[degree]],
      voicing: tones[i].map(midi => midi + shift), jazzTarget: song ? "free" : "form",
    };
  });
  const [ii, v, tonic] = changes;
  let bars: AccompanimentBar[] = changes.map(change => [change]);
  if (stage === "intro") {
    bars = [[{ ...ii, extension: undefined, voicing: [53 + shift, 60 + shift], jazzTarget: "form" }],
      ...changes.map((change): AccompanimentBar => [{ ...change, chord: change.extension! }])];
  }
  if (stage === "long") bars = [[ii], [v], [tonic], [tonic]];
  if (stage === "short") bars = [[ii, { ...v, beat: 2 }], [tonic]];

  // An original top line above the comping register, indexed by eighth note in each bar.
  const phrase = stage === "long"
    ? [[76, 0, 0, 77, 0, 0, 81, 0], [0, 79, 0, 0, 76, 0, 74, 0],
       [71, 0, 74, 0, 76, 0, 0, 0], [0, 0, 74, 0, 72, 0, 0, 0]]
    : [[76, 0, 0, 77, 0, 76, 74, 0], [71, 0, 74, 0, 72, 0, 0, 0]];
  const index = jazzStages.indexOf(stage);
  return {
    id: jazzLessonId(stage, key), style: "jazz", jazz: { stage, key }, bpm: 72, bars,
    nextLesson: index < jazzStages.length - 1 ? jazzLessonId(jazzStages[index + 1], key)
      : jazzLessonId("a", (key + 1) % jazzKeys.length),
    melody: song ? phrase.map(bar => bar.map(note => note ? note + shift : 0)) : undefined,
  };
}

/** An optional separately played low root belongs to the bass, not to the four-note hand shape. */
export function jazzVerdict(chord: AccompanimentChord, notes: readonly number[]): JazzVerdict {
  const sorted = [...new Set(notes)].sort((a, b) => a - b);
  if (sorted.length > chord.voicing.length && sorted[0] % 12 === chord.bass % 12) sorted.shift();
  const shifted = sorted[0] - chord.voicing[0];
  const exact = sorted.length === chord.voicing.length && shifted % 12 === 0 &&
    chord.voicing.every((note, i) => note + shifted === sorted[i]);
  if (exact) return "correct";
  const withBass = [chord.bass, ...notes];
  if (validateChord(chord.extension ?? chord.chord, withBass, [])) {
    if (chord.jazzTarget !== "form") return "correct";
    if (chord.extension) {
      const missingColor = chord.voicing.some(note => {
        const interval = (note - chord.bass + 120) % 12;
        return (interval === 2 || interval === 9) && !notes.some(n => n % 12 === note % 12);
      });
      if (missingColor) return "tension";
    }
    return "form";
  }
  const base = chord.chord.replace(/m9$/, "m7").replace(/maj9$/, "maj7").replace(/13$/, "7");
  if (chord.extension && validateChord(base, withBass, [])) return "tension";
  return sorted.length >= chord.voicing.length ? "wrong" : "partial";
}

export function completedJazzLessons(rows: readonly { lesson: string; bestMatched: number }[]) {
  return [...new Set(rows.filter(row => {
    const exercise = parseJazzId(row.lesson);
    return exercise && row.bestMatched === jazzLesson(exercise.stage, exercise.key).bars.length;
  }).map(row => row.lesson))];
}
