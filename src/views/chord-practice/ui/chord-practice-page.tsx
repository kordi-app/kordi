"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { DEFAULT_DRILL_SETTINGS, type DrillSettings } from "@/entities/chord-practice";
import { usePianoInput } from "@/features/piano-player";
import { deviceRoadmapStore } from "@/features/accompaniment-playback";
import { PopRoadmap } from "./pop-roadmap";
import { accountRoadmapStore, useDrillGame } from "@/features/chord-practice";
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
import { Link } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { buttonVariants } from "@/shared/ui/button-variants";
import { displaySuffix } from "@/shared/lib/music";
import { ReviewEntryLink } from "./review-entry-link";

/**
 * Practice names are already spelled for the chosen key (Bbmaj7 in F major),
 * so only the suffix is re-written in chart style: maj → M (Bbmaj7 → BbM7).
 */
const practiceChordLabel = (name: string | undefined) => (name ? displaySuffix(name) : null);

export function ChordPracticePage({ signedIn, quick }: { signedIn: boolean; quick: boolean }) {
  if (quick) return <QuickPractice signedIn={signedIn} />;
  return <RoadmapPage key={String(signedIn)} signedIn={signedIn} />;
}

function RoadmapPage({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("popRoadmap");
  const jazz = useTranslations("accompaniment.jazzCourse");
  const piano = usePianoInput();
  return <PopRoadmap store={signedIn ? accountRoadmapStore : deviceRoadmapStore} piano={piano}
    quickAction={<Link href={{ pathname: ROUTES.CHORD_PRACTICE, query: { mode: "quick" } }} className={buttonVariants({ variant: "outline" })}>{t("quick")}</Link>}
    libraryAction={<><Link href={ROUTES.ACCOMPANIMENT} className={buttonVariants({ variant: "ghost", size: "sm" })}>{t("library")}</Link>
      <Link href={{ pathname: ROUTES.ACCOMPANIMENT, query: { lesson: "jintro0" } }} className={buttonVariants({ variant: "ghost", size: "sm" })}>{jazz("enter")}</Link></>}
    reviewAction={<ReviewEntryLink signedIn={signedIn} />} />;
}

function QuickPractice({ signedIn }: { signedIn: boolean }) {
  const roadmap = useTranslations("popRoadmap");
  const t = useTranslations("chordPractice");
  const [settings, setSettings] = useState<DrillSettings>(DEFAULT_DRILL_SETTINGS);

  const piano = usePianoInput();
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
    <div className="w-full px-page-x pt-4 pb-page-y md:px-page-x-wide md:pt-5">
      <div className="mx-auto w-full max-w-[44rem] space-y-10">
        <div className="flex flex-wrap items-center justify-end gap-3">
          {isIdle ? (
            <>
              <Link href={ROUTES.CHORD_PRACTICE} className={buttonVariants({ variant: "outline", size: "sm" })}>
                {roadmap("back")}
              </Link>
              <ReviewEntryLink signedIn={signedIn} />
            </>
          ) : null}
          <MidiStatus inline midiName={midi.selectedDevice?.name} fallback={t("noMidiDevice")} status={midi.status}
            devices={midi.devices} selectedDeviceId={midi.selectedDeviceId} onSelectDevice={midi.selectDevice} />
        </div>

        {isIdle ? (
          <div className="space-y-4">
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
          <div className="flex flex-col items-center gap-6">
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

        <PracticeKeyboard input={piano} feedback={feedbackState} hintNotes={isIdle ? undefined : hint?.midi} />
      </div>
    </div>
  );
}
