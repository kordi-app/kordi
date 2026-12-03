import { useCallback, useEffect, useRef, useState } from "react";
import * as Tone from "tone";
import { leaseTransport } from "./transport";
import {
  matchesAccompaniment,
  type AccompanimentLesson,
  type AccompanimentResult,
} from "./accompaniment";

type PracticeMode = "guided" | "play";
type Mode = "listen" | PracticeMode;
const EIGHTHS_PER_BAR = 8;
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
  const current = lesson.bars[bar];
  if (!current) {
    if (eighth % 2 === 0) backing.beat.triggerAttackRelease("32n", time, eighth === 0 ? 1 : 0.6);
    return;
  }

  const style = lesson.id;
  if (eighth === 0 || eighth === 4 || (style === "jazz" && eighth % 2 === 0)) {
    const fifth = style === "jazz" && eighth >= 4 ? 7 : 0;
    backing.bass.triggerAttackRelease(midiFrequency(current.bass + fifth), "8n", time, 0.85);
  }
  if (eighth % 2 === 0 || style !== "pop") {
    const accent = eighth === 2 || eighth === 6;
    backing.beat.triggerAttackRelease("32n", time, accent ? 0.85 : 0.36);
  }
  if (mode !== "listen") return;

  const { voicing } = current;
  if (style === "pop") {
    backing.keys.triggerAttackRelease(midiFrequency(voicing[eighth % voicing.length]), "8n", time, 0.72);
  } else if (eighth === 0 || eighth === (style === "jazz" ? 3 : 5)) {
    backing.keys.triggerAttackRelease(voicing.map(midiFrequency), "4n", time, 0.7);
  }
}

export function useAccompaniment(
  lesson: AccompanimentLesson,
  activeNotes: readonly { midi: number }[],
  ensureAudioStarted: () => Promise<void>,
  onComplete?: (mode: PracticeMode, results: readonly AccompanimentResult[]) => void,
) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [position, setPosition] = useState({ bar: -1, beat: -1 });
  const [completedMode, setCompletedMode] = useState<PracticeMode | null>(null);
  const [results, setResults] = useState<AccompanimentResult[]>([]);
  const [audioError, setAudioError] = useState(false);
  const generation = useRef(0);
  const stopAudio = useRef<(() => void) | null>(null);
  const attempt = useRef({
    bar: -1,
    downbeat: 0,
    played: new Set<number>(),
    firstNote: 0,
    result: null as AccompanimentResult | null,
  });
  const previousNotes = useRef<typeof activeNotes>([]);

  useEffect(() => {
    const attacks = activeNotes.filter((note) => !previousNotes.current.includes(note));
    previousNotes.current = activeNotes;
    const current = attempt.current;
    const bar = lesson.bars[current.bar];
    if (!mode || mode === "listen" || !bar || current.result || attacks.length === 0) return;

    const now = performance.now();
    if (current.played.size === 0) current.firstNote = now;
    for (const { midi } of attacks) current.played.add(midi);
    // A clean simultaneous chord can recover from earlier wrong notes. The accumulated
    // set also lets the learner play the illustrated voicing as an arpeggio.
    const held = activeNotes.map(({ midi }) => midi);
    const accumulated = matchesAccompaniment(bar, [...current.played]);
    if (accumulated || matchesAccompaniment(bar, held)) {
      const attackTime = accumulated ? current.firstNote : now;
      current.result = attackTime - current.downbeat <= ON_TIME_MS ? "onTime" : "late";
    }
  }, [activeNotes, lesson, mode]);

  const retire = useCallback(() => {
    generation.current++;
    stopAudio.current?.();
    stopAudio.current = null;
    attempt.current.bar = -1;
  }, []);

  useEffect(() => retire, [retire]);

  const stop = useCallback(() => {
    retire();
    setMode(null);
    setPosition({ bar: -1, beat: -1 });
  }, [retire]);

  async function start(nextMode: Mode) {
    retire();
    const id = generation.current;
    setCompletedMode(null);
    setResults([]);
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
      lease.set({ bpm: lesson.bpm, swing: lesson.id === "jazz" ? 0.6 : 0, swingSubdivision: "8n" });
      let tick = 0;
      const runResults: AccompanimentResult[] = [];
      lease.repeat((time) => {
        const bar = Math.floor(tick / EIGHTHS_PER_BAR) - 1;
        const eighth = tick++ % EIGHTHS_PER_BAR;
        if (bar < lesson.bars.length) playBarTick(backing, lesson, nextMode, bar, eighth, time);
        if (eighth % 2 !== 0 || bar > lesson.bars.length) return;

        Tone.getDraw().schedule(() => {
          if (id !== generation.current || !lease.active) return;
          if (eighth === 0) {
            const previous = attempt.current;
            if (previous.bar >= 0 && nextMode !== "listen") {
              const result = previous.result ?? "tryAgain";
              runResults.push(result);
              setResults([...runResults]);
            }
            attempt.current = { bar, downbeat: performance.now(), played: new Set(), firstNote: 0, result: null };
          }
          if (bar === lesson.bars.length) {
            stop();
            if (nextMode !== "listen") {
              setCompletedMode(nextMode);
              onComplete?.(nextMode, runResults);
            }
          } else {
            setPosition({ bar, beat: eighth / 2 });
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
    setCompletedMode(null);
    setResults([]);
    setAudioError(false);
  }, [stop]);

  return { mode, completedMode, position, results, audioError, start, stop, selectLesson };
}
