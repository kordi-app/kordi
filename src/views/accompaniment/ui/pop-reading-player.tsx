import { useEffect, useEffectEvent } from "react";
import { useTranslations } from "next-intl";
import { chordAtBeat, practiceTempo, type AccompanimentResult } from "@kordi/practice/accompaniment";
import { readingLesson, type ReadingAttempt, type ReadingStage } from "@kordi/practice/pop-reading";
import { useAccompaniment } from "@/features/accompaniment-playback";
import type { usePianoInput } from "@/features/piano-player";
import { MidiStatus, PracticeKeyboard } from "@/widgets/piano-keyboard";
import { MetronomeDisplay } from "@/widgets/chord-practice-game";
import { Button } from "@/shared/ui/button";
import { ChordChart } from "@/widgets/chord-chart";

export type ReadingTake = {
  stage: ReadingAttempt["stage"];
  attemptId: string;
  chart: ReadingStage;
  practiceBar: number;
};

export function PopReadingPlayer({ take, piano, onFinish }: {
  take: ReadingTake;
  piano: ReturnType<typeof usePianoInput>;
  onFinish: (results: readonly AccompanimentResult[]) => void;
}) {
  const t = useTranslations("accompaniment");
  const practice = take.stage === "practice";
  const full = readingLesson(take.chart);
  const range = { first: take.practiceBar - 1, last: take.practiceBar };
  const lesson = practice
    ? { ...full, bpm: practiceTempo(full.bpm, range), bars: full.bars.slice(range.first, range.last + 1) }
    : full;
  const run = useAccompaniment(lesson, piano.activeNotes, (_, results) => onFinish(results));
  const begin = () => void run.start(practice ? "guided" : "play");
  const startOnMount = useEffectEvent(begin);
  useEffect(() => { startOnMount(); }, []);
  const { bar, beat } = run.position;
  return (
    <section aria-label={t(`reading.${take.stage}`)} className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-3 py-4 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-headline-md">{t(`reading.${take.stage}`)}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm tabular-nums">{lesson.bpm} BPM</span>
          <MidiStatus inline status={piano.midi.status} midiName={piano.midi.selectedDevice?.name} fallback={t("noMidiDevice")}
            devices={piano.midi.devices} selectedDeviceId={piano.midi.selectedDeviceId} onSelectDevice={piano.midi.selectDevice} />
        </div>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <p role="status" className="text-sm text-muted-foreground">
          {bar < 0 ? t(beat < 0 ? "starting" : "countIn") : t(practice ? "guided" : "play")}
        </p>
        {bar < 0 && <MetronomeDisplay currentBeat={beat} beatsPerBar={4} isPlaying={beat >= 0} />}
        {beat >= 0 && <ChordChart lesson={lesson} bar={bar} beat={beat} range={null} />}
        {run.audioError && <div role="alert">{t("audioError")} <Button onClick={begin}>{t("reading.retry")}</Button></div>}
        <Button variant="outline" onClick={() => { run.stop(); onFinish(run.results); }}>{t("reading.stop")}</Button>
      </div>
      <div className="min-w-0 max-sm:[--piano-key-height:clamp(7rem,21svh,13rem)] max-sm:[&_kbd]:hidden">
        <PracticeKeyboard input={piano} showDynamics hintNotes={practice && bar >= 0 ? [...chordAtBeat(lesson.bars[bar], beat).voicing] : undefined} />
      </div>
    </section>
  );
}
