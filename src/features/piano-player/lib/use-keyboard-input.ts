"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  NOTE_KEY_OFFSETS,
  JAZZ_KEY_OFFSETS,
  CONTROL_KEYS,
  DEFAULT_OCTAVE,
  MIN_OCTAVE,
  MAX_OCTAVE,
  VELOCITY_STEP,
  DEFAULT_VELOCITY,
  offsetToMidi,
} from "@/shared/lib/music";
import { shouldIgnoreKey } from "@/shared/lib/dom/should-ignore-key";

interface UseKeyboardInputOptions {
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
  onSustainChange?: (on: boolean) => void;
  enabled?: boolean;
  extended?: boolean;
}

export function useKeyboardInput({
  onNoteOn,
  onNoteOff,
  onSustainChange,
  enabled = true,
  extended = false,
}: UseKeyboardInputOptions) {
  const [octave, setOctave] = useState(DEFAULT_OCTAVE);
  const [velocity, setVelocity] = useState(DEFAULT_VELOCITY);
  const [sustain, setSustain] = useState(false);

  const pressedKeys = useRef(new Map<string, number>());

  // Effect Events read the latest octave/velocity/sustain without making the
  // key listeners re-subscribe on every change.
  const pressNote = useEffectEvent((code: string, offset: number) => {
    const midi = offsetToMidi(offset, octave);
    pressedKeys.current.set(code, midi);
    onNoteOn(midi, velocity / 127);
  });
  const releaseNote = useEffectEvent((midi: number) => onNoteOff(midi));
  const toggleSustain = () => {
    const next = !sustain;
    setSustain(next);
    onSustainChange?.(next);
  };
  const toggleSustainFromKey = useEffectEvent(toggleSustain);
  const changeOctave = (step: number) => setOctave(previous => Math.max(MIN_OCTAVE, Math.min(MAX_OCTAVE, previous + step)));

  useEffect(() => {
    if (!enabled) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.repeat) return;
      // browser/OS shortcuts (Cmd+C, Ctrl+S, Alt+…), typing in a field, and Space/Enter on a
      // focused button or link are not notes
      if (shouldIgnoreKey(e)) return;

      const { code } = e;

      if (code === CONTROL_KEYS.OCTAVE_DOWN) {
        e.preventDefault();
        changeOctave(-1);
        return;
      }
      if (code === CONTROL_KEYS.OCTAVE_UP) {
        e.preventDefault();
        changeOctave(1);
        return;
      }
      if (code === CONTROL_KEYS.VELOCITY_DOWN) {
        e.preventDefault();
        setVelocity((prev) => Math.max(1, prev - VELOCITY_STEP));
        return;
      }
      if (code === CONTROL_KEYS.VELOCITY_UP) {
        e.preventDefault();
        setVelocity((prev) => Math.min(127, prev + VELOCITY_STEP));
        return;
      }
      if (code === CONTROL_KEYS.SUSTAIN) {
        e.preventDefault();
        toggleSustainFromKey();
        return;
      }

      const offset = (extended ? JAZZ_KEY_OFFSETS : NOTE_KEY_OFFSETS)[code];
      if (offset === undefined) return;
      if (pressedKeys.current.has(code)) return;

      e.preventDefault();
      pressNote(code, offset);
    }

    function handleKeyUp(e: KeyboardEvent) {
      const { code } = e;
      const midi = pressedKeys.current.get(code);
      if (midi === undefined) return;

      e.preventDefault();
      pressedKeys.current.delete(code);
      // An octave change can put a second physical key on the same pitch.
      if (![...pressedKeys.current.values()].includes(midi)) releaseNote(midi);
    }

    // keys held while focus leaves (Alt-Tab, switching tabs, navigating away) never get a
    // keyup: let them all go, or a sustaining instrument drones forever
    function releaseAll() {
      for (const midi of new Set(pressedKeys.current.values())) releaseNote(midi);
      pressedKeys.current.clear();
    }
    function handleVisibility() {
      if (document.hidden) releaseAll();
    }

    window.addEventListener("keydown", handleKeyDown, { passive: false });
    window.addEventListener("keyup", handleKeyUp, { passive: false });
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("visibilitychange", handleVisibility);
      releaseAll();
    };
  }, [enabled, extended]);

  return { octave, velocity, sustain, changeOctave, setVelocity, toggleSustain };
}
