"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { DEFAULT_DRILL_SETTINGS, type DrillSettings } from "@/entities/chord-practice";
import type { usePianoInput } from "@/features/piano-player";
import { useDrillGame } from "@/features/chord-practice/drill";
import {
  MidiStatus,
  PracticeKeyboard,
} from "@/widgets/piano-keyboard";
import { ChordPrompt } from "@/widgets/chord-prompt";
import {
  MetronomeDisplay,
  DrillScore,
  DrillControls,
  DrillSettingsPanel,
} from "@/widgets/chord-practice-game";
import { displaySuffix } from "@/shared/lib/music";

/**
 * Practice names are already spelled for the chosen key (Bbmaj7 in F major),
 * so only the suffix is re-written in chart style: maj → M (Bbmaj7 → BbM7).
 */
const practiceChordLabel = (name: string | undefined) => (name ? displaySuffix(name) : null);

export function QuickPractice({ piano, navigation }: { piano: ReturnType<typeof usePianoInput>; navigation: ReactNode }) {
  const roadmap = useTranslations("popRoadmap");
  const t = useTranslations("chordPractice");
  const [settings, setSettings] = useState<DrillSettings>(DEFAULT_DRILL_SETTINGS);

  const { activeNotes, isAudioStarted, startAudio, midi } = piano;

  const { state, feedbackState, hint, metronome, start, stop, pause, resume } =
    useDrillGame(settings, activeNotes);
  const current = state.currentChord;

  // the start button is the gesture that unlocks sound (no separate prompt)
  const startWithSound = () => {
    if (!isAudioStarted) startAudio();
    start();
  };

  const isIdle = state.status === "idle";

  const controls = (
    <DrillControls
      ns="chordPractice"
      status={state.status}
      onStart={startWithSound}
      onStop={stop}
      onPause={pause}
      onResume={resume}
    />
  );

  return (
    <div className="practice-surface w-full px-page-x py-2 sm:pt-4 sm:pb-page-y md:px-page-x-wide md:pt-5">
      <div className="mx-auto w-full max-w-5xl space-y-3 sm:space-y-10">
        <div className="flex flex-wrap items-center justify-end gap-3">
          {isIdle && navigation}
          <MidiStatus inline midi={midi} fallback={t("noMidiDevice")} />
        </div>

        {isIdle ? (
          <div className="mx-auto max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-t9 font-bold text-foreground">{roadmap("quick")}</h1>
                <p className="mt-1 text-t3 text-muted-foreground">
                  {t(`mode_${settings.gameMode}`)} · {settings.chordSource === "progression"
                    ? t("source_progression")
                    : t(`difficulty_${settings.difficulty}`)}
                </p>
              </div>
              {controls}
            </div>
            <DrillSettingsPanel
              ns="chordPractice"
              settings={settings}
              onChange={setSettings}
              onClose={() => {}}
              isOpen
              inline
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 sm:gap-6">
            <ChordPrompt
              ns="chordPractice"
              chordName={practiceChordLabel(current?.name)}
              caption={current?.numeral ? `${current.keyName} · ${current.numeral}` : null}
              hintNotes={settings.showHints ? (hint?.labels ?? null) : undefined}
              nextChordName={practiceChordLabel(state.nextChord?.name)}
              showNext={settings.showNextChord}
              feedbackState={feedbackState}
            />

            {settings.metronomeVisualEnabled && (
              <MetronomeDisplay
                beatsPerBar={metronome.beatsPerBar}
                currentBeat={metronome.currentBeat}
                isPlaying={metronome.isPlaying}
              />
            )}

            <DrillScore state={state} />
          </div>
        )}

        {isIdle ? null : <div className="flex justify-center">{controls}</div>}

        <PracticeKeyboard fillWidth input={piano} feedback={feedbackState} hintNotes={isIdle ? undefined : hint?.midi} />
      </div>
    </div>
  );
}
