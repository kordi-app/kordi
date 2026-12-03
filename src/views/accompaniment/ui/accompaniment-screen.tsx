"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { AccompanimentLesson, useAccompaniment } from "@/features/accompaniment-playback";
import type { usePianoInput } from "@/features/piano-player";
import { MetronomeDisplay } from "@/widgets/chord-practice-game";
import { MidiStatus, PracticeKeyboard } from "@/widgets/piano-keyboard";
import { displaySuffix } from "@/shared/lib/music";
import { Button } from "@/shared/ui/button";
import { LessonPicker } from "./lesson-picker";
import { SessionResult } from "./session-result";

export function AccompanimentScreen({ lesson, onSelectLesson, piano, training, back, saveStatus }: {
  lesson: AccompanimentLesson;
  onSelectLesson: (lesson: AccompanimentLesson) => void;
  piano: ReturnType<typeof usePianoInput>;
  training: ReturnType<typeof useAccompaniment>;
  back?: ReactNode;
  saveStatus?: ReactNode;
}) {
  const t = useTranslations("accompaniment");
  const { mode, completedMode, position: { bar, beat } } = training;
  const currentIndex = Math.max(0, bar);
  const current = lesson.bars[currentIndex];
  const upcoming = lesson.bars.slice(currentIndex + 1);
  const previousResult = bar > 0 ? training.results[bar - 1] : undefined;
  const modeLabel = mode && (beat < 0 ? t("starting") : bar < 0 ? t("countIn") : t(mode));

  function start(nextMode: "listen" | "guided" | "play") {
    void piano.startAudio().catch(() => {});
    void training.start(nextMode);
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-1 flex-col gap-2 px-3 py-2 sm:gap-4 sm:px-page-x sm:py-5 md:px-page-x-wide">
      <header className="space-y-2 border-b border-border pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-headline-md">{t("title")}</h1>
          {back}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <LessonPicker lesson={lesson} onSelect={onSelectLesson} />
          <span className="text-xs tabular-nums text-muted-foreground">{lesson.bpm} BPM</span>
          <div className="ms-auto max-w-full">
            <MidiStatus inline midiName={piano.midi.selectedDevice?.name} fallback={t("noMidiDevice")} status={piano.midi.status}
              devices={piano.midi.devices} selectedDeviceId={piano.midi.selectedDeviceId} onSelectDevice={piano.midi.selectDevice} />
          </div>
        </div>
      </header>

      <div className="flex min-h-52 flex-1 flex-col items-center justify-center gap-2 py-2 sm:min-h-64">
        {completedMode ? (
          <SessionResult lesson={lesson} results={training.results} onReplay={() => start(completedMode)} onChooseMode={training.selectLesson} />
        ) : (
          <section aria-label={t("progression")} className="flex w-full flex-col items-center gap-2 text-center">
            {modeLabel && <div className="flex min-h-5 items-center justify-center gap-3">
              <p role="status" className="text-sm text-muted-foreground"><span key={modeLabel} data-motion="status-text">{modeLabel}</span></p>
              <MetronomeDisplay currentBeat={beat} beatsPerBar={4} isPlaying={beat >= 0} />
            </div>}
            <p data-current-chord className="font-heading text-6xl leading-none font-semibold tracking-tight sm:text-8xl">{displaySuffix(current.chord)}</p>
            <p className="flex min-h-6 flex-wrap items-baseline justify-center gap-x-2 text-muted-foreground">
              <span className="text-xs">{upcoming.length ? t("stage.next") : t("stage.finalBar")}</span>
              {upcoming.length > 0 && <span className="text-base font-medium">{upcoming.map(({ chord }) => displaySuffix(chord)).join(" → ")}</span>}
            </p>
            {mode ? (
              <>
                <p className="min-h-5 text-xs text-muted-foreground">{previousResult && t(`result.${previousResult}`)}</p>
                <Button variant="outline" onClick={training.stop}>{t("stop")}</Button>
              </>
            ) : (
              <>
                <p className="max-w-md text-xs text-muted-foreground sm:text-sm">{t(`lessons.${lesson.id}.tip`)}</p>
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
        <PracticeKeyboard input={piano} showDynamics hintNotes={mode === "guided" && bar >= 0 ? [...current.voicing] : undefined} />
      </div>
    </div>
  );
}
