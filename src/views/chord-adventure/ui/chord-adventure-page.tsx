"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { adventureQueries } from "@/entities/chord-adventure";
import { useAdventureGame } from "@/features/chord-adventure";
import { usePianoInput } from "@/features/piano-player";
import { AdventureStage } from "@/widgets/chord-adventure-stage";
import { MidiStatus, PracticeKeyboard } from "@/widgets/piano-keyboard";
import { Button } from "@/shared/ui/button";

/**
 * Chord Adventure: the chord quiz as an endless run. The piano is the only
 * control — the game screen above plays itself out.
 */
export function ChordAdventurePage() {
  const t = useTranslations("chordAdventure");
  const piano = usePianoInput();
  const { activeNotes, isAudioStarted, startAudio, midi } = piano;
  const { view, clock, start, result, problem, saving } = useAdventureGame({ activeNotes, isAudioStarted, startAudio });
  const action = useRef<HTMLButtonElement>(null);

  // when the run ends, put focus on "try again" (keyboard players needn't hunt for it)
  useEffect(() => {
    if (view.phase === "over") action.current?.focus();
  }, [view.phase]);

  if (view.phase === "ready") {
    return (
      <div className="grid w-full flex-1 place-items-center px-page-x py-10 md:px-page-x-wide">
        <section className="w-full max-w-lg space-y-6 rounded-container border border-stroke-neutral-subtle bg-bg-layer-floating px-6 py-10 text-center shadow-raised sm:px-10">
          <h1 className="text-t9 font-bold text-fg-neutral sm:text-t11">{t("title")}</h1>
          <p className="mx-auto max-w-sm text-t3 leading-relaxed text-fg-neutral-muted">{t("intro")}</p>
          {problem === "chords" ? <p role="alert" className="text-t3 text-fg-critical">{t("chordsFailed")}</p> : null}
          <Button className="w-full max-w-64" size="lg" onClick={() => void start()}>
            {t("start")}
          </Button>
          <TopRuns />
        </section>
      </div>
    );
  }

  return (
    // sits high on the page: the game screen and the keyboard should fit in one view
    <div className="w-full px-page-x pt-4 pb-page-y md:px-page-x-wide md:pt-5">
      {/* the game screen (2:1) and the keyboard share one width: as wide as the window allows,
          but short enough that the keyboard stays visible below (~24rem for keyboard + chrome) */}
      <div className="mx-auto w-full max-w-[min(80rem,max(26rem,calc((100svh-24rem)*2)))] space-y-3">
        <div className="flex justify-end">
          <MidiStatus inline midiName={midi.selectedDevice?.name} fallback={t("noMidiDevice")} />
        </div>

        <div className="relative w-full">
          <AdventureStage view={view} clock={clock} />

          {/* over the screen where it fits: from lg. Narrower (phones, and tablets with the sidebar open) the
              screen is shorter than the card, so it sits below */}
          {view.phase === "over" ? (
            <div className="mt-3 flex justify-center lg:absolute lg:rounded-card lg:inset-0 lg:mt-0 lg:items-center lg:bg-palette-gray-1000/35 lg:p-4">
              <div role="status" aria-live="polite" className="w-full max-w-sm rounded-container bg-bg-layer-floating p-5 shadow-raised">
                <p className="text-t3 text-fg-neutral-muted">{t("gameOver")}</p>
                <p className="mt-1 text-t9 font-bold tabular-nums text-fg-neutral">{t("score", { score: view.score })}</p>
                <p className="text-t3 text-fg-neutral-muted">{t("defeated", { count: view.defeated })}</p>
                <p className="mt-between-text h-5 text-t3 text-fg-neutral-muted">
                  {saving
                    ? t("saving")
                    : problem === "save"
                      ? t("saveFailed")
                      : result
                        ? result.saved
                        ? t("newBest", { rank: result.rank })
                        : t("best", { score: result.bestScore, rank: result.rank })
                      : null}
                </p>
                <Button ref={action} className="mt-4 w-full" size="lg" onClick={() => void start()}>
                  {t("retry")}
                </Button>
                <TopRuns />
              </div>
            </div>
          ) : null}
          {view.phase === "loading" ? (
            <div role="status" className="absolute inset-0 flex items-center justify-center text-t4 text-fg-neutral-inverted">
              {t("loading")}
            </div>
          ) : null}
        </div>

        <PracticeKeyboard input={piano} />
      </div>
    </div>
  );
}

/** All-time top runs, under the start / retry button. */
function TopRuns() {
  const t = useTranslations("chordAdventure");
  const { data } = useQuery(adventureQueries.rankings());
  if (!data || data.length === 0) return null;
  return (
    <div className="mt-5 border-t border-stroke-neutral-subtle pt-3 text-left">
      <p className="text-t1 font-medium text-fg-neutral-subtle">{t("ranking")}</p>
      <ol className="mt-1.5 space-y-1">
        {data.slice(0, 5).map((entry) => (
          <li key={`${entry.rank}-${entry.nickname}`} className="flex items-baseline gap-2 text-t3 text-fg-neutral">
            <span className="w-4 tabular-nums text-fg-neutral-subtle">{entry.rank}</span>
            <span className="min-w-0 flex-1 truncate">{entry.nickname}</span>
            <span className="tabular-nums">{t("score", { score: entry.score })}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
