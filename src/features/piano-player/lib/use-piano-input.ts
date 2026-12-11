"use client";

import { useCallback, useRef, useState } from "react";
import { useActiveNotes } from "@/entities/note";
import { useKeyboardInput } from "./use-keyboard-input";
import { useMidiInput } from "./use-midi-input";
import { useSoundEngine } from "./use-sound-engine";

/**
 * Facade hook: wires up sound engine + keyboard + MIDI + mouse input.
 * Eliminates duplicated callback wrappers in piano-page and chord-quiz-page.
 */
export function usePianoInput(extendedKeyboard = false, { touchFreePlay = false } = {}) {
  const { activeNotes, noteOn, noteOff } = useActiveNotes();

  const {
    isAudioStarted,
    isLoaded,
    startAudio,
    handleNoteOn,
    handleNoteOff,
    setSustain,
    ringingNotes,
    isMuted,
    toggleMute,
  } = useSoundEngine({ noteOn, noteOff });

  // Sustain is active while either the Tab toggle or the MIDI pedal holds it
  const keySustainRef = useRef(false);
  const pedalSustainRef = useRef(false);
  const [pedalSustain, setPedalSustain] = useState(false);

  const applySustain = useCallback(() => {
    setSustain(keySustainRef.current || pedalSustainRef.current);
  }, [setSustain]);

  const handleKeySustain = useCallback(
    (on: boolean) => {
      keySustainRef.current = on;
      applySustain();
    },
    [applySustain]
  );

  const handlePedalSustain = useCallback(
    (on: boolean) => {
      pedalSustainRef.current = on;
      setPedalSustain(on);
      applySustain();
    },
    [applySustain]
  );

  // Source-specific handlers (Factory pattern)
  const keyboardNoteOn = useCallback(
    (midi: number, velocity: number) => handleNoteOn(midi, velocity, "keyboard"),
    [handleNoteOn]
  );
  const keyboardNoteOff = useCallback(
    (midi: number) => handleNoteOff(midi, "keyboard"),
    [handleNoteOff]
  );

  const keyboard = useKeyboardInput({
    onNoteOn: keyboardNoteOn,
    onNoteOff: keyboardNoteOff,
    onSustainChange: handleKeySustain,
    extended: extendedKeyboard,
    enabled: isAudioStarted,
  });

  const midiNoteOn = useCallback(
    (midi: number, velocity: number) => handleNoteOn(midi, velocity, "midi"),
    [handleNoteOn]
  );
  const midiNoteOff = useCallback(
    (midi: number) => handleNoteOff(midi, "midi"),
    [handleNoteOff]
  );

  const [midiRequested, setMidiRequested] = useState(false);
  const { devices, selectedDeviceId, selectDevice, status } = useMidiInput({
    onNoteOn: midiNoteOn,
    onNoteOff: midiNoteOff,
    onSustainChange: handlePedalSustain,
    enabled: touchFreePlay ? midiRequested : isAudioStarted,
  });

  const pointerVelocity = touchFreePlay ? keyboard.velocity / 127 : 0.8;
  const mouseNoteOn = useCallback(
    (midi: number) => handleNoteOn(midi, pointerVelocity, "mouse"),
    [handleNoteOn, pointerVelocity]
  );
  const mouseNoteOff = useCallback(
    (midi: number) => handleNoteOff(midi, "mouse"),
    [handleNoteOff]
  );

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId);

  return {
    activeNotes,
    ringingNotes,
    isAudioStarted,
    isLoaded,
    startAudio,
    keyboard: { ...keyboard, extended: extendedKeyboard, sustain: keyboard.sustain || pedalSustain },
    midi: {
      status, devices, selectedDevice, selectedDeviceId, selectDevice,
      connect: touchFreePlay ? () => {
        void startAudio();
        setMidiRequested(true);
      } : undefined,
    },
    mouse: { onNoteOn: mouseNoteOn, onNoteOff: mouseNoteOff },
    sound: { isMuted, toggleMute },
  };
}
