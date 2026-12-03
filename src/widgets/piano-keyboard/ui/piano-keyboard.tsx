"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { PianoKey } from "@/shared/ui/piano-key";
import { cn } from "@/shared/lib/utils";
import {
  isBlackKey,
  midiToNoteName,
  buildKeyboardLabelMap,
} from "@/shared/lib/music";
import type { ActiveNote } from "@/entities/note";

interface PianoKeyboardProps {
  startMidi?: number;
  endMidi?: number;
  /** Fill a practice surface, keeping keys at least their natural width on phones. */
  fillWidth?: boolean;
  /** MIDI note to centre on when the instrument overflows its viewport. */
  centerMidi?: number;
  activeNotes: ActiveNote[];
  /** Pedal-sustained notes shown with a lighter highlight */
  ringingNotes?: number[];
  /** Tones of a chord being hinted — their own colour, under a pressed key's */
  hintNotes?: number[];
  commonNotes?: readonly number[];
  onNoteOn: (midi: number) => void;
  onNoteOff: (midi: number) => void;
  showShortcuts?: boolean;
  octave?: number;
  extended?: boolean;
  className?: string;
}

/** The standard white-key width, also the minimum for a full-width instrument. */
const WHITE_KEY_PX = 32;
/** A real white key is about 6.5× as long as it is wide (23.5 × 150 mm). */
const KEY_LENGTH_RATIO = 6.5;

// Black key offsets relative to the white key on the left (percentage of white key width)
const BLACK_KEY_OFFSETS: Record<number, number> = {
  1: 0.6, // C#
  3: 0.8, // D#
  6: 0.6, // F#
  8: 0.7, // G#
  10: 0.8, // A#
};

export function PianoKeyboard({
  startMidi = 48,
  endMidi = 84,
  fillWidth = false,
  centerMidi,
  activeNotes,
  ringingNotes,
  hintNotes,
  commonNotes,
  onNoteOn,
  onNoteOff,
  showShortcuts = true,
  octave = 3,
  extended = false,
  className,
}: PianoKeyboardProps) {
  const keyboardLabelMap = useMemo(
    () => buildKeyboardLabelMap(octave, extended),
    [octave, extended],
  );

  const activeMidiSet = useMemo(
    () => new Set(activeNotes.map((n) => n.midi)),
    [activeNotes],
  );

  const ringingMidiSet = useMemo(
    () => new Set(ringingNotes ?? []),
    [ringingNotes],
  );

  const hintMidiSet = useMemo(() => new Set(hintNotes ?? []), [hintNotes]);

  const { whiteKeys, blackKeys, whiteKeyCount } = useMemo(() => {
    const whites: { midi: number; index: number }[] = [];
    const blacks: { midi: number; whiteIndex: number }[] = [];

    let wIndex = 0;
    for (let midi = startMidi; midi <= endMidi; midi++) {
      if (isBlackKey(midi)) {
        blacks.push({ midi, whiteIndex: wIndex - 1 });
      } else {
        whites.push({ midi, index: wIndex });
        wIndex++;
      }
    }

    return { whiteKeys: whites, blackKeys: blacks, whiteKeyCount: wIndex };
  }, [startMidi, endMidi]);

  const t = useTranslations("a11y");
  const helpId = useId();
  const [focusMidi, setFocusMidi] = useState(centerMidi ?? 60);
  const tabMidi = Math.max(startMidi, Math.min(endMidi, focusMidi));
  const input = useKeyInput(onNoteOn, onNoteOff, startMidi, endMidi);

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport) return;
    const centerKeys = () => {
      if (centerMidi === undefined) {
        viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
        return;
      }
      // When scrolled, keys are at their natural width. Open on a whole white
      // key so its octave label and touch target are both visible at the edge.
      const center = whiteKeys.filter(key => key.midi < centerMidi).length + 0.5;
      const firstWhite = Math.round(center - viewport.clientWidth / (2 * WHITE_KEY_PX));
      viewport.scrollLeft = firstWhite * WHITE_KEY_PX;
    };
    centerKeys();
    if (!fillWidth) return;
    const observer = new ResizeObserver(centerKeys);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [whiteKeys, centerMidi, fillWidth]);

  return (
    <div
      ref={scrollRef}
      className={cn(
        "w-full overflow-x-auto overscroll-x-contain",
        className,
      )}
    >
      <span className="sr-only" id={helpId}>{t("playPianoKey")}</span>
      <div className="mx-auto" style={{ width: whiteKeyCount * WHITE_KEY_PX, minWidth: fillWidth ? "100%" : undefined }}>
        {/* keys don't pan (a touch plays them), so touch screens get this strip to swipe the keyboard along */}
        <div
          aria-hidden
          className={cn("relative h-6 touch-pan-x select-none", !fillWidth && "hidden pointer-coarse:block")}
        >
          {whiteKeys
            .filter(({ midi }) => midi % 12 === 0)
            .map(({ midi, index }) => (
              <span
                key={midi}
                className="absolute bottom-1 text-t1 text-fg-neutral-subtle"
                style={{ left: `${(index / whiteKeyCount) * 100}%` }}
              >
                {midiToNoteName(midi)}
              </span>
            ))}
        </div>
        <div
          role="group"
          aria-label={t("pianoKeyboard")}
          className="relative flex w-full touch-none select-none"
          aria-describedby={helpId}
          onFocus={event => {
            const midi = (event.target as HTMLElement).dataset.midi;
            if (midi !== undefined) setFocusMidi(Number(midi));
          }}
          {...input}
          style={{ height: `var(--piano-key-height, ${WHITE_KEY_PX * KEY_LENGTH_RATIO}px)` }}
        >
          {/* White keys */}
          {whiteKeys.map(({ midi }) => (
            <PianoKey
              key={midi}
              midi={midi}
              tabIndex={midi === tabMidi ? 0 : -1}
              isBlack={false}
              isActive={activeMidiSet.has(midi)}
              isRinging={!activeMidiSet.has(midi) && ringingMidiSet.has(midi)}
              isCommon={commonNotes?.includes(midi)}
              isHinted={!activeMidiSet.has(midi) && hintMidiSet.has(midi)}
              noteName={midiToNoteName(midi)}
              keyboardShortcut={
                showShortcuts ? keyboardLabelMap.get(midi) : undefined
              }
            />
          ))}

          {/* Black keys (positioned absolutely) */}
          {blackKeys.map(({ midi, whiteIndex }) => {
            const keyInOctave = midi % 12;
            const offset = BLACK_KEY_OFFSETS[keyInOctave] ?? 0.65;
            const leftPercent = ((whiteIndex + offset) / whiteKeyCount) * 100;

            return (
              <div
                key={midi}
                className="absolute top-0 h-full"
                style={{
                  left: `${leftPercent}%`,
                  width: `${(0.6 / whiteKeyCount) * 100}%`,
                }}
              >
                <PianoKey
                  midi={midi}
                  tabIndex={midi === tabMidi ? 0 : -1}
                  isBlack={true}
                  isActive={activeMidiSet.has(midi)}
                  isRinging={
                    !activeMidiSet.has(midi) && ringingMidiSet.has(midi)
                  }
                  isCommon={commonNotes?.includes(midi)}
                  isHinted={!activeMidiSet.has(midi) && hintMidiSet.has(midi)}
                  noteName={midiToNoteName(midi)}
                  keyboardShortcut={
                    showShortcuts ? keyboardLabelMap.get(midi) : undefined
                  }
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** The key under a point on screen (black keys sit on top, so they win). */
function keyAt(x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-midi]");
  const midi = el ? Number(el.dataset.midi) : NaN;
  return Number.isNaN(midi) ? null : midi;
}

/**
 * Pointer input for the whole keyboard: each pointer (mouse, pen, every finger) holds
 * the key under it, and dragging hands the note over from key to key — a glissando.
 * The keyboard captures the pointer and hit-tests the keys itself, since a key that
 * captured it would keep the note to itself.
 */
function useKeyInput(onNoteOn: (midi: number) => void, onNoteOff: (midi: number) => void, start: number, end: number) {
  const activationTimer = useRef<number | undefined>(undefined);
  const held = useRef(new Map<number | string, number | null>());

  const moveTo = useCallback(
    (pointerId: number | string, midi: number | null) => {
      const previous = held.current.get(pointerId) ?? null;
      if (previous === midi) return;
      if (midi === null && typeof pointerId === "string") held.current.delete(pointerId);
      else held.current.set(pointerId, midi);
      // another finger may still be holding the key this one left
      const stillHeld = (m: number) => [...held.current.values()].includes(m);
      if (previous !== null && !stillHeld(previous)) onNoteOff(previous);
      if (midi !== null && [...held.current.values()].filter((m) => m === midi).length === 1) onNoteOn(midi);
    },
    [onNoteOn, onNoteOff],
  );

  const release = useCallback(
    (e: React.PointerEvent) => {
      if (!held.current.has(e.pointerId)) return;
      moveTo(e.pointerId, null);
      held.current.delete(e.pointerId);
    },
    [moveTo],
  );

  // leaving the page mid-press: let every note go
  useEffect(() => {
    const pointers = held.current;
    const releaseAll = () => {
      window.clearTimeout(activationTimer.current);
      for (const midi of new Set(pointers.values())) if (midi !== null) onNoteOff(midi);
      pointers.clear();
    };
    window.addEventListener("blur", releaseAll);
    return () => {
      window.removeEventListener("blur", releaseAll);
      releaseAll();
    };
  }, [onNoteOff]);

  return {
    onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
      const value = (event.target as HTMLElement).dataset.midi;
      if (value === undefined || event.metaKey || event.ctrlKey || event.altKey) return;
      const midi = Number(value);
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) moveTo(event.key, midi);
        return;
      }
      const directions: Record<string, number> = { ArrowLeft: midi - 1, ArrowRight: midi + 1, Home: start, End: end };
      const next = directions[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const target = Math.max(start, Math.min(end, next));
      event.currentTarget.querySelector<HTMLButtonElement>(`[data-midi="${target}"]`)?.focus();
    },
    onKeyUp(event: React.KeyboardEvent) {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      moveTo(event.key, null);
    },
    onBlur() {
      moveTo("Enter", null);
      moveTo(" ", null);
    },
    onClick(event: React.MouseEvent) {
      // Assistive technology can activate a button without a keyboard or pointer event.
      if (event.detail !== 0) return;
      const value = (event.target as HTMLElement).closest<HTMLElement>("[data-midi]")?.dataset.midi;
      if (value === undefined) return;
      window.clearTimeout(activationTimer.current);
      moveTo("activate", Number(value));
      activationTimer.current = window.setTimeout(() => moveTo("activate", null), 120);
    },
    onPointerDown: useCallback(
      (e: React.PointerEvent<HTMLElement>) => {
        if (e.button !== 0) return;
        const midi = keyAt(e.clientX, e.clientY);
        if (midi === null) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        moveTo(e.pointerId, midi);
      },
      [moveTo],
    ),
    onPointerMove: useCallback(
      (e: React.PointerEvent) => {
        if (held.current.has(e.pointerId)) moveTo(e.pointerId, keyAt(e.clientX, e.clientY));
      },
      [moveTo],
    ),
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };
}
