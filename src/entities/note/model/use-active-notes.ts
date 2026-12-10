"use client";

import { useCallback, useRef, useState } from "react";
import type { ActiveNote } from "./types";

export function useActiveNotes() {
  const held = useRef(new Map<number, Map<ActiveNote["source"], ActiveNote>>());
  const [activeNotes, setActiveNotes] = useState<ActiveNote[]>([]);

  const syncState = useCallback(() => {
    // Show each pitch once, with the velocity of the most recent input still holding it.
    setActiveNotes(Array.from(held.current.values(), (sources) => [...sources.values()].at(-1)!));
  }, []);

  const noteOn = useCallback(
    (midi: number, velocity: number, source: ActiveNote["source"]) => {
      const sources = held.current.get(midi) ?? new Map<ActiveNote["source"], ActiveNote>();
      sources.delete(source);
      sources.set(source, { midi, velocity, source });
      held.current.set(midi, sources);
      syncState();
    },
    [syncState]
  );

  const noteOff = useCallback(
    (midi: number, source?: ActiveNote["source"]) => {
      const sources = held.current.get(midi);
      if (!sources || (source !== undefined && !sources.delete(source))) return false;
      const released = source === undefined || sources.size === 0;
      if (released) held.current.delete(midi);
      syncState();
      return released;
    },
    [syncState]
  );

  const allNotesOff = useCallback(() => {
    held.current.clear();
    syncState();
  }, [syncState]);

  return { activeNotes, noteOn, noteOff, allNotesOff };
}
