import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { validateChord } from "@kordi/music/chord-validator";
import { chordAtBeat, type AccompanimentLesson } from "@kordi/practice/accompaniment";
import { popShapes, type PopStep, type PopResult } from "@kordi/practice/pop-roadmap";
import { useAccompaniment } from "@/features/accompaniment-playback";
import type { usePianoInput } from "@/features/piano-player";
import { ChordChart } from "@/widgets/chord-chart";
import { MetronomeDisplay } from "@/widgets/chord-practice-game";
import { MidiStatus, PracticeKeyboard } from "@/widgets/piano-keyboard";
import { DEFAULT_OCTAVE, offsetToMidi } from "@/shared/lib/music";
import { Button } from "@/shared/ui/button";

type Piano = ReturnType<typeof usePianoInput>;
type PlayerProps = { piano: Piano; onFinish: (results: readonly PopResult[]) => void };

function CourseKeyboard({ piano, voicing }: { piano: Piano; voicing?: readonly number[] }) {
  const start = offsetToMidi(0, piano.keyboard.octave);
  const shift = start - offsetToMidi(0, DEFAULT_OCTAVE);
  return <PracticeKeyboard input={piano} startMidi={start} endMidi={start + 16}
    hintNotes={voicing?.map(note => note + shift)} />;
}

function ShapeDrill({ piano, onFinish }: PlayerProps) {
  const t = useTranslations("popRoadmap");
  const [index, setIndex] = useState(0);
  const pointerNotes = useRef(new Set<number>());
  const lastNotes = useRef(piano.activeNotes);
  const shape = popShapes[index];
  const inspect = useEffectEvent(() => {
    const notes = piano.activeNotes;
    const attacks = notes.filter(n => !lastNotes.current.includes(n));
    lastNotes.current = notes;
    if (!attacks.length) return;
    // A mouse can play one key at a time. Keyboard and MIDI can sound a whole chord.
    for (const note of attacks.filter(n => n.source === "mouse")) {
      if (!shape.voicing.some(midi => midi % 12 === note.midi % 12)) pointerNotes.current.clear();
      else pointerNotes.current.add(note.midi);
    }
    if (!validateChord(shape.chord, notes.map(n => n.midi)) &&
        !validateChord(shape.chord, [...pointerNotes.current])) return;
    pointerNotes.current.clear();
    if (index === 0) setIndex(1);
    else onFinish(["matched", "matched"]);
  });
  useEffect(() => { inspect(); }, [piano.activeNotes]);
  return <>
    <div role="status" className="space-y-2 text-center">
      <p className="text-sm tabular-nums text-muted-foreground">{index + 1} / 2</p>
      <strong className="block text-6xl font-semibold">{shape.chord}</strong>
      <p>{t(index === 0 ? "shapeC" : "shapeAm")}</p>
    </div>
    <CourseKeyboard piano={piano} voicing={shape.voicing} />
  </>;
}

function ChartDrill({ lesson, guided, piano, onFinish }: PlayerProps & { lesson: AccompanimentLesson; guided: boolean }) {
  const t = useTranslations("accompaniment");
  const run = useAccompaniment(lesson, piano.activeNotes, (_, results) => onFinish(results));
  const begin = () => void run.start(guided ? "guided" : "play");
  const beginOnMount = useEffectEvent(begin);
  useEffect(() => { beginOnMount(); }, []);
  const { bar, beat } = run.position;
  const lastBar = guided && bar > 0 ? run.results[bar - 1] : undefined;
  return <>
    <div className="flex flex-col items-center gap-4">
      <p role="status" className="text-sm text-muted-foreground">
        {bar < 0 ? t(beat < 0 ? "starting" : "countIn") : t(guided ? "guided" : "play")} · {lesson.bpm} BPM
      </p>
      <div className="flex h-4 items-center"><MetronomeDisplay currentBeat={beat} beatsPerBar={4} isPlaying={beat >= 0} /></div>
      <ChordChart lesson={lesson} bar={bar} beat={beat} range={null} />
      {guided && <p role="status" className="min-h-5 text-sm text-muted-foreground">
        {lastBar && <>{t("chart.measure", { n: bar })} · {t(`result.${lastBar}`)}</>}
      </p>}
      {run.audioError && <div role="alert">{t("audioError")} <Button onClick={begin}>{t("reading.retry")}</Button></div>}
    </div>
    <CourseKeyboard piano={piano}
      voicing={guided && bar >= 0 ? chordAtBeat(lesson.bars[bar], beat).voicing : undefined} />
  </>;
}

export function PopRoadmapPlayer({ step, lesson, piano, onFinish, onExit }: PlayerProps & {
  step: PopStep; lesson: AccompanimentLesson | null; onExit: () => void;
}) {
  const t = useTranslations("popRoadmap");
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);
  return <section className="mx-auto w-full max-w-3xl space-y-8 px-4 py-6 sm:px-8 max-sm:[&_kbd]:hidden">
    <header className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onExit}>{t("back")}</Button>
        <MidiStatus inline midiName={piano.midi.selectedDevice?.name} fallback={t("noMidi")}
          status={piano.midi.status} devices={piano.midi.devices} selectedDeviceId={piano.midi.selectedDeviceId} onSelectDevice={piano.midi.selectDevice} />
      </div>
      <h1 ref={title} tabIndex={-1} className="text-headline-md outline-none">{t(step + ".title")}</h1>
      <p className="text-sm text-muted-foreground">{t(step + ".instruction")}</p>
    </header>
    {lesson ? <ChartDrill lesson={lesson} guided={step === "poppulse"} piano={piano} onFinish={onFinish} />
      : <ShapeDrill piano={piano} onFinish={onFinish} />}
  </section>;
}
