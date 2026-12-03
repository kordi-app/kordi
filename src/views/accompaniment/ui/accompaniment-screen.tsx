"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ACCOMPANIMENT_LESSONS } from "@kordi/practice/accompaniment";
import type { useAccompaniment } from "@kordi/practice/use-accompaniment";
import type { usePianoInput } from "@/features/piano-player";
import { MetronomeDisplay } from "@/widgets/chord-practice-game";
import { MidiStatus, PracticeKeyboard } from "@/widgets/piano-keyboard";
import { displaySuffix } from "@/shared/lib/music";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

type Lesson = (typeof ACCOMPANIMENT_LESSONS)[number];

export function AccompanimentScreen({ lesson, onSelectLesson, piano, training, back, saveStatus }: {
  lesson: Lesson;
  onSelectLesson: (lesson: Lesson) => void;
  piano: ReturnType<typeof usePianoInput>;
  training: ReturnType<typeof useAccompaniment>;
  back?: ReactNode;
  saveStatus?: ReactNode;
}) {
  const t = useTranslations("accompaniment");
  const { bar, beat } = training.position;
  const current = lesson.bars[bar];
  const modeLabel = training.mode && (beat < 0 ? t("starting") : current ? t(training.mode) : t("countIn"));

  function start(mode: "listen" | "guided" | "play") {
    void piano.startAudio().catch(() => {});
    void training.start(mode);
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-page-x py-page-y md:px-page-x-wide">
      <header className="space-y-2">
        {back}
        <h1 className="text-t9 font-bold text-foreground">{t("title")}</h1>
        <p className="text-t3 text-muted-foreground">{t("description")}</p>
      </header>

      <div role="group" aria-label={t("choose")} className="grid gap-2 sm:grid-cols-3">
        {ACCOMPANIMENT_LESSONS.map((item) => (
          <Button
            key={item.id}
            aria-pressed={lesson.id === item.id}
            variant={lesson.id === item.id ? "default" : "outline"}
            className="h-auto min-h-10 whitespace-normal"
            onClick={() => {
              if (lesson.id === item.id) return;
              onSelectLesson(item);
            }}
          >
            {t(`lessons.${item.id}.title`)}
          </Button>
        ))}
      </div>

      <section aria-label={t("progression")} className="space-y-4 rounded-card border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="max-w-md text-t3 text-muted-foreground">{t(`lessons.${lesson.id}.tip`)}</p>
          <span className="text-t3 tabular-nums text-muted-foreground">{lesson.bpm} BPM</span>
        </div>
        <ol className="flex flex-wrap gap-2">
          {lesson.bars.map((item, index) => {
            const result = training.results[index];
            return (
              <li key={item.chord} aria-current={bar === index ? "step" : undefined} className={cn(
                "min-w-16 flex-1 rounded-control border border-border px-3 py-2 text-center",
                bar === index && "border-primary bg-primary text-primary-foreground",
              )}>
                <span className="font-heading text-t6 font-semibold">{displaySuffix(item.chord)}</span>
                {result ? <p className="text-t1">{t(`result.${result}`)}</p> : null}
              </li>
            );
          })}
        </ol>
        {training.mode ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="status" className="text-t3 text-muted-foreground">
                <span key={modeLabel || undefined} data-motion="status-text" className="inline-block">{modeLabel}</span>
              </p>
              <MetronomeDisplay currentBeat={beat} beatsPerBar={4} isPlaying={beat >= 0} />
            </div>
            <Button variant="outline" onClick={training.stop}>{t("stop")}</Button>
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => start("listen")}>{t("listen")}</Button>
            <Button onClick={() => start("guided")}>{t("guided")}</Button>
            <Button variant="outline" onClick={() => start("play")}>{t("play")}</Button>
          </div>
        )}
        {saveStatus}
        {training.audioError ? <p role="alert" className="text-t3 text-destructive">{t("audioError")}</p> : null}
      </section>

      <div className="flex justify-end">
        <MidiStatus inline midiName={piano.midi.selectedDevice?.name} fallback={t("noMidiDevice")} />
      </div>
      <PracticeKeyboard
        input={piano}
        showDynamics
        hintNotes={training.mode === "guided" && current ? [...current.voicing] : undefined}
      />
    </div>
  );
}
