export {
  NOTE_NAMES,
  OCTAVE_SIZE,
  MIDI_MIN,
  MIDI_MAX,
  type NoteName,
  type NoteWithOctave,
} from "./constants";

export {
  midiToNoteName,
  noteNameToMidi,
  midiToOctave,
  isBlackKey,
  getKeyIndex,
} from "./note-utils";

export { detectChord } from "./chord-detection";

export {
  toDisplayChordName,
  rootLabel,
  bassLabel,
  displaySuffix,
  chordToneLabel,
} from "./note-names";

export {
  CHORD_TEMPLATES,
  NOTE_LABELS,
  type ChordType,
} from "./chord-templates";

export {
  ALL_KEYS,
  getDiatonicChords,
  isInKey,
  rootNameToIndex,
  indexToRootName,
  type KeySignature,
  type DiatonicChord,
} from "./music-theory";

export {
  generateChordPool,
  createChordDeck,
  type GeneratedChord,
} from "./chord-generator";

export { isPartialChord, validateChord, type AnswerFeedback } from "./chord-validator";

export { getChordHint, type ChordHint } from "./chord-hint";

export {
  PROGRESSION_IDS,
  KEY_CYCLE,
  majorKeyName,
  buildProgression,
  progressionSequence,
  createProgressionDeck,
  type ProgressionId,
  type ProgressionKey,
  type ProgressionChord,
} from "./progressions";

export { toPitchClasses, pitchClassesEqual } from "./pitch-class";

export {
  TIME_SIGNATURE_CONFIGS,
  type TimeSignature,
  type TimeSignatureConfig,
} from "./time-signature";

export {
  NOTE_KEY_OFFSETS,
  JAZZ_KEY_OFFSETS,
  CONTROL_KEYS,
  DEFAULT_OCTAVE,
  MIN_OCTAVE,
  MAX_OCTAVE,
  VELOCITY_STEP,
  DEFAULT_VELOCITY,
  offsetToMidi,
  buildKeyboardLabelMap,
} from "./keyboard-map";
