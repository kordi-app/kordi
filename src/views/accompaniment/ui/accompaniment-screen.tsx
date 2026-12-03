"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { AccompanimentLesson, useAccompaniment } from "@/features/accompaniment-playback";
import type { usePianoInput } from "@/features/piano-player";
import { MetronomeDisplay } from "@/widgets/chord-practice-game";
import { MidiStatus, PracticeKeyboard } from "@/widgets/piano-keyboard";
import { accompanimentTitle, jazzKeyboardRange, jazzLesson, jazzNote, jazzVoicingLabels } from "@kordi/practice/jazz-voicings";
import { JazzVoicingControls } from "./jazz-voicing-controls";
import { findAccompanimentLesson, chordAtBeat, practiceTempo, type BarRange } from "@kordi/practice/accompaniment";
import { deviceReadingStore } from "@/features/accompaniment-playback";
import type { ReadingStore } from "@kordi/practice/pop-reading";
import { PopReadingCourse } from "./pop-reading-course";
import { ChordChart } from "@/widgets/chord-chart";
import { Button } from "@/shared/ui/button";
import { LessonPicker } from "./lesson-picker";
import { SessionResult } from "./session-result";

export function AccompanimentScreen({ lesson, onSelectLesson, piano, training, back, saveStatus, learnedJazz = [], readingStore = deviceReadingStore, readingKey = "device" }: {
  lesson: AccompanimentLesson;
  onSelectLesson: (lesson: AccompanimentLesson) => void;
  piano: ReturnType<typeof usePianoInput>;
  training: ReturnType<typeof useAccompaniment>;
  back?: ReactNode;
  saveStatus?: ReactNode;
  learnedJazz?: readonly string[];
  readingStore?: ReadingStore;
  readingKey?: string;
}) {
  const [checking, setChecking] = useState(false);
  const t = useTranslations("accompaniment");
  const jazz = lesson.jazz;
  const { mode, completedMode, position: { bar, beat } } = training;
  const stopButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (mode) stopButton.current?.focus({ preventScroll: true }); }, [mode]);
  const range = mode || completedMode ? training.range : null;
  const nextLesson = (completedMode === "play" || (jazz && completedMode === "guided")) && !range && training.results.every((result) => result === "onTime")
    ? findAccompanimentLesson(lesson.nextLesson)
    : undefined;
  const current = chordAtBeat(lesson.bars[Math.max(0, bar)], beat);
  const measure = lesson.bars[Math.max(0, bar)];
  const changeIndex = measure.indexOf(current);
  const previous = changeIndex > 0 ? measure[changeIndex - 1] : lesson.bars[bar - 1]?.at(-1);
  const showingNotes = jazz && mode === "guided" && bar >= 0;
  const common = showingNotes ? current.voicing.filter(note => previous?.voicing.includes(note)) : undefined;
  const feedback = training.voicingFeedback;
  const previousResult = training.results[bar - (range?.first ?? 0) - 1];
  const modeLabel = mode && (beat < 0 ? t("starting") : bar < 0 ? t("countIn") : t(mode));

  function start(nextMode: "listen" | "guided" | "play", selection: BarRange | null = null) {
    void piano.startAudio().catch(() => {});
    void training.start(nextMode, selection);
  }

  if (checking) return <PopReadingCourse key={readingKey} store={readingStore} storageKey={readingKey} piano={piano} onExit={() => setChecking(false)} />;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-1 flex-col gap-2 px-3 py-2 sm:gap-4 sm:px-page-x sm:py-5 md:px-page-x-wide">
      <header className="space-y-1 border-b border-border pb-2 sm:space-y-2 sm:pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-headline-md">{t("title")}</h1>
          <div className="flex flex-wrap gap-1">
            {lesson.style === "pop" && !mode && <Button size="sm" variant="outline" onClick={() => setChecking(true)}>{t("reading.title")}</Button>}
            {lesson.id === "jazz" && !mode && <Button size="sm" variant="outline" onClick={() => onSelectLesson(jazzLesson("intro", 0))}>{t("jazzCourse.enter")}</Button>}
            {back}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <LessonPicker lesson={lesson} onSelect={onSelectLesson} />
          <span className="text-xs tabular-nums text-muted-foreground">{practiceTempo(lesson.bpm, range)} BPM</span>
          <div className="ms-auto max-w-full">
            <MidiStatus inline midiName={piano.midi.selectedDevice?.name} fallback={t("noMidiDevice")} status={piano.midi.status}
              devices={piano.midi.devices} selectedDeviceId={piano.midi.selectedDeviceId} onSelectDevice={piano.midi.selectDevice} />
          </div>
        </div>
        {jazz && (!mode && !completedMode
          ? <JazzVoicingControls exercise={jazz} onSelect={onSelectLesson} learned={learnedJazz} />
          : <p className="text-sm font-semibold">{accompanimentTitle(lesson.id, t)}</p>)}
      </header>

      <div className="flex min-h-48 flex-1 flex-col items-center justify-center gap-1 py-1 sm:min-h-64 sm:gap-2 sm:py-2">
        {completedMode ? (
          <SessionResult lesson={lesson} results={training.results} barDetails={training.barDetails} voicingDetails={training.voicingDetails} range={range}
            nextAction={nextLesson && <Button onClick={() => onSelectLesson(nextLesson)}>{t("chart.nextLesson", { lesson: accompanimentTitle(nextLesson.id, t) })}</Button>}
            onReplay={(selection) => start(completedMode, selection)} onChooseMode={training.selectLesson} />
        ) : (
          <section aria-label={t("progression")} className="flex w-full flex-col items-center gap-2 text-center">
            {modeLabel && <div className="flex min-h-5 flex-wrap items-center justify-center gap-x-3">
              <p role="status" className="text-sm text-muted-foreground"><span key={modeLabel} data-motion="status-text">{modeLabel}</span>
                {range && <> · {t("chart.range", { first: range.first + 1, last: range.last + 1 })}</>}
              </p>
              {bar < 0 && <MetronomeDisplay currentBeat={beat} beatsPerBar={4} isPlaying={beat >= 0} />}
            </div>}
            <ChordChart lesson={lesson} bar={mode ? bar : -1} beat={beat} range={range} />
            {showingNotes && <p className="text-xs text-muted-foreground">
              {current.extension ?? current.chord} · {current.voicing.map(note => jazzNote(jazz.key, note)).join(" · ")}
              {common?.length ? " · " + t("jazzCourse.common", { notes: common.map(note => jazzNote(jazz.key, note)).join(" · ") }) : ""}
            </p>}
            {jazz && mode && mode !== "listen" && <p role="status" className="min-h-5 text-sm">
              {feedback && feedback !== "partial" ? t("jazzCourse.feedback." + feedback,
                jazzVoicingLabels(jazz.key, current)) : null}
            </p>}
            {mode ? (
              <div className="flex items-center justify-center gap-3">
                {previousResult && <p className="text-xs text-muted-foreground">{t(`result.${previousResult}`)}</p>}
                <Button ref={stopButton} variant="outline" onClick={training.stop}>{t("stop")}</Button>
              </div>
            ) : (
              <>
                <p className="max-w-md text-xs text-muted-foreground sm:text-sm">{jazz ? t("jazzCourse.tips." + jazz.stage) : t(`lessons.${lesson.id}.tip`)}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => start("listen")}>{t("listen")}</Button>
                  <Button size="sm" onClick={() => start("guided")}>{t("guided")}</Button>
                  <Button variant="outline" size="sm" onClick={() => start("play")}>{t("play")}</Button>
                </div>
              </>
            )}
          </section>
        )}
        {saveStatus}
        {training.audioError && <p role="alert" className="text-sm text-destructive">{t("audioError")}</p>}
      </div>

      <div className="min-w-0 shrink-0 max-sm:[--piano-key-height:clamp(7rem,21svh,13rem)] max-sm:[&_kbd]:hidden">
        <PracticeKeyboard input={piano} showDynamics commonNotes={common} {...jazzKeyboardRange(lesson)} hintNotes={mode === "guided" && bar >= 0 ? [...current.voicing] : undefined} />
      </div>
    </div>
  );
}
