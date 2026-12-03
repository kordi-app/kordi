import { useCallback, useEffect, useRef, useState } from "react";
import * as Tone from "tone";
import { jazzVerdict, type JazzVerdict } from "./jazz-voicings";
import { leaseTransport } from "./transport";
import {
  BEATS_PER_BAR,
  chordAtBeat,
  gradeBar,
  practiceTempo,
  matchesAccompaniment,
  type BarRange,
  type ChordChange,
  type AccompanimentLesson,
  type AccompanimentResult,
} from "./accompaniment";

type PracticeMode = "guided" | "play";
type Mode = "listen" | PracticeMode;
const EIGHTHS_PER_BAR = BEATS_PER_BAR * 2;
const ON_TIME_MS = 300;

function makeBacking() {
  const bass = new Tone.Synth({ oscillator: { type: "sine" }, volume: -18 }).toDestination();
  const beat = new Tone.NoiseSynth({
    noise: { type: "pink" },
    envelope: { attack: 0.001, decay: 0.065, sustain: 0, release: 0.03 },
    volume: -25,
  }).toDestination();
  const keys = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "triangle" },
    envelope: { attack: 0.015, decay: 0.25, sustain: 0.2, release: 0.15 },
    volume: -20,
  }).toDestination();

  return {
    bass,
    beat,
    keys,
    dispose() {
      bass.dispose();
      beat.dispose();
      keys.dispose();
    },
  };
}

const midiFrequency = (note: number) => Tone.Frequency(note, "midi").toFrequency();

function playBarTick(
  backing: ReturnType<typeof makeBacking>,
  lesson: AccompanimentLesson,
  mode: Mode,
  bar: number,
  eighth: number,
  time: number,
) {
  const measure = lesson.bars[bar];
  if (!measure) {
    if (eighth % 2 === 0) backing.beat.triggerAttackRelease("32n", time, eighth === 0 ? 1 : 0.6);
    return;
  }

  const current = chordAtBeat(measure, Math.floor(eighth / 2));
  const chordOnset = eighth === current.beat * 2;
  const style = lesson.style;
  if (chordOnset || eighth === 4 || (style === "jazz" && eighth % 2 === 0)) {
    const fifth = style === "jazz" && eighth - current.beat * 2 >= 4 ? 7 : 0;
    backing.bass.triggerAttackRelease(midiFrequency(current.bass + fifth), "8n", time, 0.85);
  }
  if (eighth % 2 === 0 || style !== "pop") {
    const accent = eighth === 2 || eighth === 6;
    backing.beat.triggerAttackRelease("32n", time, accent ? 0.85 : 0.36);
  }
  const melody = lesson.melody?.[bar]?.[eighth];
  if (melody) backing.keys.triggerAttackRelease(midiFrequency(melody), "8n", time, 0.82);
  if (mode !== "listen") return;

  const { voicing } = current;
  if (style === "pop") {
    backing.keys.triggerAttackRelease(midiFrequency(voicing[eighth % voicing.length]), "8n", time, 0.72);
  } else if (chordOnset || eighth === (style === "jazz" ? 3 : 5)) {
    backing.keys.triggerAttackRelease(voicing.map(midiFrequency), "4n", time, 0.7);
  }
}

export function useAccompaniment(
  lesson: AccompanimentLesson,
  activeNotes: readonly { midi: number; source?: string }[],
  ensureAudioStarted: () => Promise<void>,
  onComplete?: (mode: PracticeMode, results: readonly AccompanimentResult[]) => void,
) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [position, setPosition] = useState({ bar: -1, beat: -1 });
  const [completedMode, setCompletedMode] = useState<PracticeMode | null>(null);
  const [range, setRange] = useState<BarRange | null>(null);
  const [results, setResults] = useState<AccompanimentResult[]>([]);
  const [barDetails, setBarDetails] = useState<AccompanimentResult[][]>([]);
  const [voicingFeedback, setVoicingFeedback] = useState<JazzVerdict | null>(null);
  const [voicingDetails, setVoicingDetails] = useState<(JazzVerdict | null)[][]>([]);
  const [audioError, setAudioError] = useState(false);
  const generation = useRef(0);
  const stopAudio = useRef<(() => void) | null>(null);
  const attempt = useRef({
    chord: null as ChordChange | null,
    downbeat: 0,
    played: new Set<number>(),
    firstNote: 0,
    result: null as AccompanimentResult | null,
    feedback: null as JazzVerdict | null,
  });
  const previousNotes = useRef<typeof activeNotes>([]);

  useEffect(() => {
    const attacks = activeNotes.filter((note) => !previousNotes.current.includes(note));
    previousNotes.current = activeNotes;
    const current = attempt.current;
    const chord = current.chord;
    if (!mode || mode === "listen" || !chord || current.result || attacks.length === 0) return;

    const now = performance.now();
    if (current.played.size === 0) current.firstNote = now;
    for (const { midi } of attacks) current.played.add(midi);
    // A clean simultaneous chord can recover from earlier wrong notes. The accumulated
    // set also lets the learner play the illustrated voicing as an arpeggio.
    const held = activeNotes.map(({ midi }) => midi);
    // A physical A/B hand shape is graded from sounding notes. A single pointer can
    // enter its pitches one at a time, preserving the actual octave of each note.
    const allowArpeggio = !chord.jazzTarget || attacks.every(note => note.source === "mouse");
    const accumulated = allowArpeggio && matchesAccompaniment(chord, [...current.played]);
    if (accumulated || matchesAccompaniment(chord, held)) {
      const attackTime = accumulated ? current.firstNote : now;
      current.result = attackTime - current.downbeat <= ON_TIME_MS ? "onTime" : "late";
      if (chord.jazzTarget) {
        current.feedback = null;
        setVoicingFeedback("correct");
      }
    } else if (chord.jazzTarget) {
      const verdict = jazzVerdict(chord, allowArpeggio ? [...current.played] : held);
      if (verdict !== "partial") {
        current.feedback = verdict;
        setVoicingFeedback(verdict);
        if (allowArpeggio && current.played.size >= chord.voicing.length) current.played.clear();
      }
    }
  }, [activeNotes, mode]);

  const retire = useCallback(() => {
    generation.current++;
    stopAudio.current?.();
    stopAudio.current = null;
    attempt.current.chord = null;
  }, []);

  useEffect(() => retire, [retire]);

  const stop = useCallback(() => {
    retire();
    setMode(null);
    setPosition({ bar: -1, beat: -1 });
  }, [retire]);

  async function start(nextMode: Mode, selection: BarRange | null = null) {
    retire();
    const id = generation.current;
    const first = selection?.first ?? 0;
    const last = selection?.last ?? lesson.bars.length - 1;
    setRange(selection);
    setCompletedMode(null);
    setResults([]);
    setBarDetails([]);
    setVoicingDetails([]);
    setVoicingFeedback(null);
    setAudioError(false);
    setPosition({ bar: -1, beat: -1 });
    setMode(nextMode);

    try {
      await ensureAudioStarted();
      if (id !== generation.current) return;
      const backing = makeBacking();
      const lease = leaseTransport();
      stopAudio.current = () => {
        lease.release();
        backing.dispose();
      };
      lease.set({ bpm: practiceTempo(lesson.bpm, selection), swing: lesson.style === "jazz" ? 0.6 : 0, swingSubdivision: "8n" });
      let tick = 0;
      const runResults: AccompanimentResult[] = [];
      const details: AccompanimentResult[][] = [];
      let chordResults: AccompanimentResult[] = [];
      const verdicts: (JazzVerdict | null)[][] = [];
      let measureVerdicts: (JazzVerdict | null)[] = [];
      lease.repeat((time) => {
        const relativeBar = Math.floor(tick / EIGHTHS_PER_BAR) - 1;
        const bar = relativeBar < 0 ? -1 : first + relativeBar;
        const eighth = tick++ % EIGHTHS_PER_BAR;
        if (bar <= last) playBarTick(backing, lesson, nextMode, bar, eighth, time);
        if (eighth % 2 !== 0 || (bar > last && eighth !== 0)) return;

        const beat = eighth / 2;
        const change = bar >= 0 && bar <= last
          ? lesson.bars[bar].find((event) => event.beat === beat)
          : undefined;

        Tone.getDraw().schedule(() => {
          if (id !== generation.current || !lease.active) return;
          if (change || bar > last) {
            const previous = attempt.current;
            if (previous.chord && nextMode !== "listen") {
              chordResults.push(previous.result ?? "tryAgain");
              measureVerdicts.push(previous.feedback);
              if (beat === 0) {
                runResults.push(gradeBar(chordResults));
                details.push(chordResults);
                verdicts.push(measureVerdicts);
                measureVerdicts = [];
                chordResults = [];
                setResults([...runResults]);
              }
            }
            setVoicingFeedback(null);
            attempt.current = { chord: change ?? null, downbeat: performance.now(), played: new Set(), firstNote: 0, result: null, feedback: null };
          }
          if (bar > last) {
            stop();
            if (nextMode !== "listen") {
              setBarDetails(details);
              setVoicingDetails(verdicts);
              setCompletedMode(nextMode);
              if (!selection) onComplete?.(nextMode, runResults);
            }
          } else {
            setPosition({ bar, beat });
          }
        }, time);
      }, "8n");
      lease.start();
    } catch {
      if (id === generation.current) {
        stop();
        setAudioError(true);
      }
    }
  }

  const selectLesson = useCallback(() => {
    stop();
    setRange(null);
    setCompletedMode(null);
    setResults([]);
    setBarDetails([]);
    setVoicingDetails([]);
    setVoicingFeedback(null);
    setAudioError(false);
  }, [stop]);

  return { mode, completedMode, range, position, results, barDetails, voicingFeedback, voicingDetails, audioError, start, stop, selectLesson };
}
