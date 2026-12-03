"use client";

import type { ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { usePianoInput } from "@/features/piano-player";
import { getTotalScore } from "@/entities/chord-quiz";
import { useQuizOrchestrator } from "@/features/chord-quiz";
import { MidiStatus, PracticeKeyboard } from "@/widgets/piano-keyboard";
import { ChordPrompt } from "@/widgets/chord-prompt";
import {
  DifficultySelect,
  QuizProgress,
  QuizResult,
  QuizFeedbackOverlay,
} from "@/widgets/chord-quiz-panel";
import { toDisplayChordName } from "@/shared/lib/music";
import { SectionHeader } from "@/shared/ui/section-header";
import { Countdown } from "@/shared/ui/countdown";
import { Link } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { buttonVariants } from "@/shared/ui/button-variants";
import { useStoreValue, type ValueStore } from "@/shared/lib/react/value-store";

export function ChordQuizPage() {
  const t = useTranslations("chordQuiz");
  const piano = usePianoInput();
  const { activeNotes, isAudioStarted, startAudio, midi } = piano;

  const {
    state,
    currentChord,
    feedbackState,
    timeLeft,
    showCountdown,
    countdownSeconds,
    isFetching,
    loadFailed,
    resultMutation,
    canRetrySubmit,
    handleSelectDifficulty,
    handleCountdownComplete,
    handleRetry,
    handleRetrySubmit,
    handleBackToSelect,
  } = useQuizOrchestrator({ activeNotes, isAudioStarted, startAudio });

  const isPlaying = state.phase === "playing";
  // provisional running total (local instant feedback); the result screen shows the server's
  const totalScore = getTotalScore(state.answers);

  return (
    <>
      <QuizFeedbackOverlay feedback={feedbackState} />

      <section className="practice-surface mx-auto flex w-full max-w-5xl min-w-0 flex-1 flex-col gap-4 px-4 py-3 sm:gap-6 sm:px-8 sm:py-6">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border pb-3">
          <SectionHeader as="h1" size="lg">{t("title")}</SectionHeader>
          {isPlaying && <MidiStatus inline midi={midi} fallback={t("noMidiDevice")} />}
        </header>

        {state.phase === "select" && !showCountdown && (
          <div className="space-y-3">
            <DifficultySelect onSelect={handleSelectDifficulty} isLoading={isFetching} />
            {loadFailed && !isFetching && <p role="alert" className="text-sm text-destructive">{t("loadError")}</p>}
          </div>
        )}

        {showCountdown && <Countdown from={countdownSeconds} onComplete={handleCountdownComplete} />}

        {isPlaying && currentChord && (
          <>
            <LiveQuizProgress
              currentIndex={state.currentIndex}
              totalCount={state.questions.length}
              timeLeft={timeLeft}
              timePerQuestionMs={state.timePerQuestionMs}
              totalScore={totalScore}
            />
            <div className="grid flex-1 place-items-center py-3 sm:py-6">
              <ChordPrompt ns="chordQuiz" chordName={toDisplayChordName(currentChord.name)} feedbackState={feedbackState} />
            </div>
            <PracticeKeyboard fillWidth centerMidi={56} input={piano} feedback={feedbackState} />
          </>
        )}

        {state.phase === "result" && (
          <QuizResult
            state={state}
            result={resultMutation.data}
            isSaving={resultMutation.isPending}
            saveFailed={resultMutation.isError}
            onRetrySave={canRetrySubmit ? handleRetrySubmit : undefined}
            onRetry={handleRetry}
            onBackToSelect={handleBackToSelect}
            muted={piano.sound.isMuted}
            reviewAction={resultMutation.data && resultMutation.data.correctCount < resultMutation.data.totalCount && (
              <Link href={ROUTES.CHORD_REVIEW} className={buttonVariants({ variant: "secondary" })}>
                {t("reviewMissed")}
              </Link>
            )}
          />
        )}
      </section>
    </>
  );
}

/** Subscribes to the countdown so only the progress bar re-renders as it ticks. */
function LiveQuizProgress({
  timeLeft,
  ...props
}: Omit<ComponentProps<typeof QuizProgress>, "timeLeft"> & { timeLeft: ValueStore<number> }) {
  return <QuizProgress {...props} timeLeft={useStoreValue(timeLeft)} />;
}
