"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { AccompanimentLesson, useAccompaniment } from "@/features/accompaniment-playback";
import type { usePianoInput } from "@/features/piano-player";
import { MetronomeDisplay } from "@/widgets/chord-practice-game";
import { MidiStatus, PracticeKeyboard } from "@/widgets/piano-keyboard";
import { accompanimentTitle, jazzKeyboardCenter, jazzLesson, jazzNote, jazzVoicingLabels } from "@kordi/practice/jazz-voicings";
import { JazzVoicingControls } from "./jazz-voicing-controls";
import { findAccompanimentLesson, chordAtBeat, practiceTempo, type BarRange } from "@kordi/practice/accompaniment";
import { deviceReadingStore } from "@/features/accompaniment-playback";
import type { ReadingStore } from "@kordi/practice/pop-reading";
import { PopReadingCourse } from "./pop-reading-course";
import { ChordChart } from "@/widgets/chord-chart";
import { Button } from "@/shared/ui/button";
import { LessonPicker } from "./lesson-picker";
import styles from "./accompaniment-screen.module.css";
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
  const jazzCourseEntry = useRef<HTMLButtonElement>(null);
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

  function selectVoicing(next: AccompanimentLesson) {
    onSelectLesson(next);
    // Choosing basic shells removes the voicing menu and reveals the course entry.
    if (next.id === "jazz") requestAnimationFrame(() => jazzCourseEntry.current?.focus({ preventScroll: true }));
  }

  if (checking) return <PopReadingCourse key={readingKey} store={readingStore} storageKey={readingKey} piano={piano} onExit={() => setChecking(false)} />;

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-headline-md">{t("title")}</h1>
          <div className="flex flex-wrap gap-1">
            {lesson.style === "pop" && <Button disabled={!!mode} size="sm" variant="outline" onClick={() => setChecking(true)}>{t("reading.title")}</Button>}
            {lesson.id === "jazz" && <Button ref={jazzCourseEntry} disabled={!!mode} size="sm" variant="outline" onClick={() => onSelectLesson(jazzLesson("intro", 0))}>{t("jazzCourse.enter")}</Button>}
            {back}
          </div>
        </div>
        <fieldset className={styles.settings} disabled={!!mode}>
          <legend className="sr-only">{t("choose")}</legend>
          <LessonPicker lesson={lesson} onSelect={onSelectLesson} />
          {jazz && <JazzVoicingControls exercise={jazz} onSelect={selectVoicing} learned={learnedJazz} />}
        </fieldset>
      </header>

      <div className={styles.instrument}>
        <div className={styles.statusBar}>
          <span>{practiceTempo(lesson.bpm, range)} BPM</span>
          <MidiStatus inline midiName={piano.midi.selectedDevice?.name} fallback={t("noMidiDevice")} status={piano.midi.status}
            devices={piano.midi.devices} selectedDeviceId={piano.midi.selectedDeviceId} onSelectDevice={piano.midi.selectDevice} />
        </div>
        <div className={styles.stage}>
          {completedMode ? (
            <SessionResult lesson={lesson} results={training.results} barDetails={training.barDetails} voicingDetails={training.voicingDetails} range={range}
              nextAction={nextLesson && <Button onClick={() => onSelectLesson(nextLesson)}>{t("chart.nextLesson", { lesson: accompanimentTitle(nextLesson.id, t) })}</Button>}
              onReplay={(selection) => start(completedMode, selection)} onChooseMode={training.selectLesson} />
          ) : (
            <section aria-label={t("progression")} className="flex w-full flex-col items-center gap-3 text-center sm:gap-4">
              <ChordChart lesson={lesson} bar={mode ? bar : -1} beat={beat} range={range} />
              <div className={styles.instructions}>
                {mode ? <>
                  {showingNotes && <p className="text-xs text-muted-foreground">
                    {current.extension ?? current.chord} · {current.voicing.map(note => jazzNote(jazz.key, note)).join(" · ")}
                    {common?.length ? " · " + t("jazzCourse.common", { notes: common.map(note => jazzNote(jazz.key, note)).join(" · ") }) : ""}
                  </p>}
                  {jazz && mode !== "listen" && <p role="status" className="text-sm">
                    {feedback && feedback !== "partial" ? t("jazzCourse.feedback." + feedback, jazzVoicingLabels(jazz.key, current)) : null}
                  </p>}
                  {bar < 0 && <MetronomeDisplay currentBeat={beat} beatsPerBar={4} isPlaying={beat >= 0} />}
                  {previousResult && <p className="text-xs text-muted-foreground">{t(`result.${previousResult}`)}</p>}
                </> : <p className="text-pretty text-sm text-muted-foreground">
                  {jazz ? t("jazzCourse.tips." + jazz.stage) : t(`lessons.${lesson.id}.tip`)}
                </p>}
              </div>
              <div className={styles.actions} data-choosing-mode={!mode || undefined}>
                {mode ? <>
                  <p role="status" className="text-sm text-muted-foreground"><span key={modeLabel} data-motion="status-text">{modeLabel}</span>
                    {range && <> · {t("chart.range", { first: range.first + 1, last: range.last + 1 })}</>}
                  </p>
                  <Button ref={stopButton} variant="outline" onClick={training.stop}>{t("stop")}</Button>
                </> : <>
                  <Button variant="outline" size="sm" onClick={() => start("listen")}>{t("listen")}</Button>
                  <Button size="sm" onClick={() => start("guided")}>{t("guided")}</Button>
                  <Button variant="outline" size="sm" onClick={() => start("play")}>{t("play")}</Button>
                </>}
              </div>
            </section>
          )}
          {saveStatus}
          {training.audioError && <p role="alert" className="text-sm text-destructive">{t("audioError")}</p>}
        </div>

        <div className={styles.keys}>
          <PracticeKeyboard input={piano} showDynamics fillWidth centerMidi={jazzKeyboardCenter(lesson)} commonNotes={common} hintNotes={mode === "guided" && bar >= 0 ? [...current.voicing] : undefined} />
        </div>
      </div>
    </div>
  );
}
