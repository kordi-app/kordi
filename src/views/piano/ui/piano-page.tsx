"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { usePianoMic, usePianoInput, InstrumentSelector } from "@/features/piano-player";
import {
  AudioStartPrompt,
  ChordDisplay,
  KeyboardBar,
  KeySelect,
  MidiStatus,
  PianoKeyboard,
} from "@/widgets/piano-keyboard";
import { Mic, Minus, Plus, Volume2, VolumeX } from "lucide-react";
import { secondaryTouchButton } from "@/shared/lib/dom/secondary-touch-button";
import { useMediaQuery } from "@/shared/lib/react/use-media-query";
import { MAX_OCTAVE, MIN_OCTAVE, offsetToMidi, type KeySignature } from "@/shared/lib/music";

// Full 88-key range (A0–C8) so real digital pianos highlight every key
const KEYBOARD_START_MIDI = 21;
const KEYBOARD_END_MIDI = 108;

export function PianoPage() {
  const touch = useMediaQuery("(pointer: coarse)");
  const piano = usePianoInput(false, { touchFreePlay: touch });
  return <FreePianoScreen piano={piano} touch={touch} />;
}

export function FreePianoScreen({ piano, touch = false }: { piano: ReturnType<typeof usePianoInput>; touch?: boolean }) {
  const t = useTranslations("piano");

  const {
    activeNotes,
    ringingNotes,
    isAudioStarted,
    isLoaded,
    startAudio,
    keyboard,
    midi,
    mouse,
    sound,
  } = piano;

  const mic = usePianoMic();
  const displayNotes = mic.active && !activeNotes.length && !ringingNotes.length ? mic.notes : ringingNotes;
  const [musicKey, setMusicKey] = useState<KeySignature | null>(null);
  return (
    <section aria-label={t("title")} className="free-piano practice-surface flex min-w-0 flex-1 flex-col px-page-x pt-4 pb-page-y md:px-page-x-wide md:pt-5">
      <div className="free-piano-settings mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
        <InstrumentSelector />
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-2 sm:gap-x-3">
          <KeySelect
            value={musicKey}
            onChange={setMusicKey}
            label={t("key")}
            autoLabel={t("autoKey")}
          />
          <button
            type="button"
            aria-pressed={mic.active}
            onClick={mic.toggle}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm hover:bg-muted aria-pressed:bg-foreground aria-pressed:text-background"
          >
            <Mic size={16} aria-hidden />
            {t(mic.active ? "micStop" : "micStart")}
          </button>
          <MidiStatus inline midi={midi} fallback={t("noMidiDevice")} />
        </div>
      </div>

      <div className="free-piano-chord flex min-h-24 flex-1 sm:min-h-48 flex-col items-center justify-center">
        <ChordDisplay
          activeNotes={activeNotes}
          ringingNotes={displayNotes}
          musicKey={musicKey}
          placeholder={t(mic.state === "off" ? "playHint" : `mic.${mic.state}`)}
        />
      </div>

      <div className="mx-auto w-full max-w-6xl">
        {touch ? (
          <TouchPianoControls piano={piano} />
        ) : <KeyboardBar
          loading={isAudioStarted && !isLoaded}
          octave={keyboard.octave}
          velocity={keyboard.velocity}
          sustain={keyboard.sustain}
          isMuted={sound.isMuted}
          onToggleMute={sound.toggleMute}
        />}

        <div className="relative">
          {!isAudioStarted && !mic.active ? (
            <AudioStartPrompt
              variant="overlay"
              title={t("clickToStart")}
              description={t("audioDescription")}
              onStart={startAudio}
            />
          ) : null}
          {/* all 88 keys: the keyboard scrolls itself, starting around middle C */}
          <div inert={!isAudioStarted}>
            <PianoKeyboard
              startMidi={KEYBOARD_START_MIDI}
              endMidi={KEYBOARD_END_MIDI}
              activeNotes={activeNotes}
              ringingNotes={displayNotes}
              onNoteOn={mouse.onNoteOn}
              onNoteOff={mouse.onNoteOff}
              showShortcuts={!touch}
              fillWidth={touch}
              centerMidi={touch ? offsetToMidi(7, keyboard.octave) : undefined}
              octave={keyboard.octave}
              className="pb-2"
            />
          </div>
        </div>

        {!touch && <p className="mt-4 text-center text-xs text-muted-foreground">
          {t("instructions")}
        </p>}
      </div>
    </section>
  );
}

const TOUCH_BUTTON = "grid size-11 shrink-0 place-items-center rounded-md border border-border bg-card disabled:opacity-40";

function TouchPianoControls({ piano }: { piano: ReturnType<typeof usePianoInput> }) {
  const t = useTranslations("piano");
  const { keyboard, sound } = piano;
  return (
    <div className="mb-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs">
      <div role="group" aria-label={t("octave")} className="flex items-center gap-1">
        <button {...secondaryTouchButton} type="button" aria-label={t("octaveDown")} disabled={keyboard.octave === MIN_OCTAVE}
          className={TOUCH_BUTTON} onClick={() => keyboard.changeOctave(-1)}><Minus size={16} /></button>
        <span className="tabular-nums">{t("octave")} {keyboard.octave}</span>
        <button {...secondaryTouchButton} type="button" aria-label={t("octaveUp")} disabled={keyboard.octave === MAX_OCTAVE}
          className={TOUCH_BUTTON} onClick={() => keyboard.changeOctave(1)}><Plus size={16} /></button>
      </div>
      <label className="flex h-11 items-center gap-1">
        {t("velocity")}
        <input type="range" min={1} max={127} value={keyboard.velocity}
          onChange={event => keyboard.setVelocity(event.target.valueAsNumber)} className="h-11 w-16 accent-primary" />
      </label>
      <button {...secondaryTouchButton} type="button" aria-pressed={keyboard.sustain} onClick={keyboard.toggleSustain}
        className="h-11 rounded-md border border-border px-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground">
        {t("sustain")}
      </button>
      <button {...secondaryTouchButton} type="button" aria-label={t(sound.isMuted ? "soundOff" : "soundOn")} aria-pressed={sound.isMuted}
        className={TOUCH_BUTTON} onClick={sound.toggleMute}>{sound.isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
      {piano.isAudioStarted && !piano.isLoaded && <p role="status" className="text-muted-foreground">{t("loadingSamples")}</p>}
    </div>
  );
}
