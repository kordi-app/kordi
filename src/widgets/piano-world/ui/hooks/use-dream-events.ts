"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { midiToNoteName } from "@/shared/lib/music";
import { LOST_NOTES, SERVER_MIN_STAY_SECONDS, WHALE_SONG, dreamRuntime, type DreamEvent } from "../../engine/dream-sea";
import { useDreamSea } from "./use-dream-sea";
import type { WorldFeedback } from "./world-feedback";

const SONG_MS = 11_000;
const CLAIM_RETRY_MS = 4_000;

interface DreamOptions {
  isGuest: boolean;
  inDream: boolean;
  ownsWhale: boolean;
  online: boolean;
  sendWhale: () => boolean;
  refreshCharacter: () => void;
  carryHome: () => void;
}

export function useDreamEvents(
  { copy, audio, say, celebrate }: WorldFeedback,
  { isGuest, inDream, ownsWhale, online, sendWhale, refreshCharacter, carryHome }: DreamOptions,
) {
  const { voice, progression, warpEffect } = audio;
  const { found, markFound, guestWhale, adoptGuestWhale } = useDreamSea();
  const [notes, setNotes] = useState(0);
  const [sungAt, setSungAt] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const arrivedAt = useRef(0);
  const hasReward = isGuest ? guestWhale : ownsWhale;

  useEffect(() => {
    if (inDream) arrivedAt.current = performance.now();
  }, [inDream]);

  const leave = useCallback(() => {
    setSungAt(null);
    setTimedOut(false);
  }, []);

  const enter = useCallback(() => {
    markFound();
    setNotes(0);
    warpEffect("arrive");
  }, [markFound, warpEffect]);

  const handleDream = useCallback(
    (event: DreamEvent) => {
      if (event.kind === "note") {
        voice("crystal", event.midi, 0.85);
        const count = dreamRuntime.found.filter(Boolean).length;
        setNotes(count);
        say(count >= LOST_NOTES.length ? copy.dreamReady : copy.dreamNote.replace("{note}", midiToNoteName(event.midi)));
        return;
      }
      setSungAt(performance.now());
      progression(WHALE_SONG.map((midi) => [midi - 24, midi]));
      celebrate();
      if (isGuest) {
        adoptGuestWhale();
        say(copy.whaleSings);
      }
    },
    [voice, say, copy, progression, celebrate, isGuest, adoptGuestWhale],
  );

  // A sent WebSocket message does not confirm the grant. The character read also
  // recovers a lost notification and an already-owned pet on older servers.
  useEffect(() => {
    if (!inDream || sungAt === null || isGuest || ownsWhale || timedOut) return;
    const eligibleAt = arrivedAt.current + SERVER_MIN_STAY_SECONDS * 1000 + 1500;
    const deadline = Math.max(eligibleAt, sungAt) + 75_000;
    const timeout = window.setTimeout(() => setTimedOut(true), Math.max(0, deadline - performance.now()));
    let retry: number | undefined;
    function claim() {
      if (online) sendWhale();
      refreshCharacter();
      retry = window.setTimeout(claim, CLAIM_RETRY_MS);
    }
    retry = window.setTimeout(claim, Math.max(0, eligibleAt - performance.now()));
    return () => {
      window.clearTimeout(timeout);
      window.clearTimeout(retry);
    };
  }, [inDream, sungAt, isGuest, ownsWhale, timedOut, online, sendWhale, refreshCharacter]);

  useEffect(() => {
    if (!inDream || sungAt === null || !hasReward) return;
    const timer = window.setTimeout(() => {
      warpEffect("depart");
      carryHome();
    }, Math.max(1500, sungAt + SONG_MS - performance.now()));
    return () => window.clearTimeout(timer);
  }, [inDream, sungAt, hasReward, carryHome, warpEffect]);

  let songMessage: string | null = null;
  if (sungAt !== null) {
    if (hasReward) songMessage = isGuest ? copy.whaleSings : copy.whaleOwned;
    else if (timedOut) songMessage = copy.whaleUnconfirmed;
    else songMessage = online ? copy.whalePending : copy.whaleOffline;
  }
  return { dreamFound: found, guestWhale, notes, songMessage, enter, leave, handleDream };
}
