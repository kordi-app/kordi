"use client";

import type { CSSProperties, ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ACCOMPANIMENT_LESSONS, type useAccompaniment } from "@/features/accompaniment-playback";
import type { usePianoInput } from "@/features/piano-player";
import { MetronomeDisplay } from "@/widgets/chord-practice-game";
import { MidiStatus, PracticeKeyboard } from "@/widgets/piano-keyboard";
import { displaySuffix } from "@/shared/lib/music";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import styles from "./accompaniment-screen.module.css";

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
  const lessonIndex = ACCOMPANIMENT_LESSONS.findIndex((item) => item.id === lesson.id);
  const { bar, beat } = training.position;
  const current = lesson.bars[bar];
  const completed = !training.mode && training.results.length === lesson.bars.length;
  const onTime = completed ? training.results.filter((result) => result === "onTime").length : 0;
  const matched = completed ? training.results.filter((result) => result !== "tryAgain").length : 0;
  const summary = completed ? t("sessionResult.summary", { onTime, matched, total: lesson.bars.length }) : "";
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

      <div
        role="group"
        aria-label={t("choose")}
        className="relative isolate grid auto-rows-fr gap-2 sm:grid-cols-3"
        style={{ "--lesson-index": lessonIndex, "--lesson-count": ACCOMPANIMENT_LESSONS.length } as CSSProperties}
      >
        <span aria-hidden="true" data-lesson-indicator="vertical" className={cn(styles.indicator, styles.vertical, "pointer-events-none absolute rounded-control bg-accent sm:hidden")} />
        <span aria-hidden="true" data-lesson-indicator="horizontal" className={cn(styles.indicator, styles.horizontal, "pointer-events-none absolute hidden rounded-control bg-accent sm:block")} />
        {ACCOMPANIMENT_LESSONS.map((item) => (
          <Button
            key={item.id}
            aria-pressed={lesson.id === item.id}
            variant="outline"
            className="relative h-auto min-h-10 bg-transparent whitespace-normal hover:bg-transparent aria-pressed:border-primary aria-pressed:font-semibold motion-reduce:transition-none"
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
        <ol key={lesson.id} className="flex flex-wrap gap-2">
          {lesson.bars.map((item, index) => {
            const result = training.results[index];
            return (
              <li key={index} data-motion="progression-chord" style={{ "--motion-step": index } as CSSProperties} aria-current={bar === index ? "step" : undefined} className={cn(
                styles.progressionChord,
                "min-w-16 flex-1 rounded-control border border-border px-3 py-2 text-center",
                bar === index && "border-primary bg-primary text-primary-foreground",
              )}>
                <span className="font-heading text-t6 font-semibold">{displaySuffix(item.chord)}</span>
                {!completed && result ? <p className="text-t1">{t(`result.${result}`)}</p> : null}
              </li>
            );
          })}
        </ol>
        <p role="status" className="sr-only">{summary}</p>
        {completed ? (
          <section aria-label={t("sessionResult.title")} className="overflow-hidden rounded-control border border-border bg-muted/40">
            <div className="space-y-2 border-b border-border p-4">
              <h2 className="text-t4 font-semibold">{t("sessionResult.title")}</h2>
              <p className="flex flex-wrap items-baseline gap-x-2 text-t3 text-muted-foreground">
                <strong className="font-mono text-t8 font-semibold tabular-nums text-foreground">{onTime}/{lesson.bars.length}</strong>
                {t("sessionResult.onTime")}
              </p>
              <p className="text-t3 text-muted-foreground">{t("sessionResult.matched", { matched, total: lesson.bars.length })}</p>
              <div aria-hidden="true" className="flex gap-1">
                {training.results.map((result, index) => (
                  <span key={index} data-motion="result-beat" style={{ "--motion-step": index } as CSSProperties}
                    className={cn(styles.resultBeat, "h-1.5 flex-1 rounded-full", result === "onTime" ? "bg-success" : result === "late" ? "bg-foreground/50" : "bg-border")} />
                ))}
              </div>
            </div>
            <ol className="divide-y divide-border">
              {training.results.map((result, index) => (
                <li key={index} data-motion="result-line" style={{ "--motion-step": index } as CSSProperties} className={cn(styles.resultLine, "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 text-t3")}>
                  <span className="flex items-center gap-3 font-mono">
                    <span aria-hidden="true" className="text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                    <span className="sr-only">{t("sessionResult.bar", { number: index + 1 })}</span>
                    {displaySuffix(lesson.bars[index].chord)}
                  </span>
                  <span className="text-muted-foreground">{t(`result.${result}`)}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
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
