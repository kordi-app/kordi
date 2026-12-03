"use client";

import { useCallback, useEffect, useRef } from "react";
import { useLocalStorage } from "@/shared/lib/react/use-local-storage";
import type { MusicBoxReplyMessage } from "../../net/protocol";
import { TEETH, TUNE, type MusicBoxEvent } from "../../engine/music-box";
import { markFound } from "./secret-places";
import type { WorldFeedback } from "./world-feedback";
import type { Banner } from "../hud/place-banner";

/** The whole tune, once the box remembers it: this long a beat (a music box's unhurried tick) */
const TUNE_BEAT_MS = 330;
/** ...starting once the last tooth you stepped has rung */
const TUNE_LEAD_MS = 700;

interface MusicBoxRewards {
  isGuest: boolean;
  ownsBrooch: boolean;
  equipGuestBrooch: () => void;
  sendMusicBox: () => "sent" | "offline" | "unsupported";
  refreshCharacter: () => void;
  showBanner: (title: string, sub: string, tone: Banner["tone"]) => void;
}

/**
 * The dreaming statue and what it dreams of: its chime as it wakes, the
 * banner as you arrive inside the music box, and the box playing its tune
 * whole again once you've stepped the opening phrase on the comb.
 */
export function useMusicBoxEvents(
  { copy, audio, say, celebrate }: WorldFeedback,
  { isGuest, ownsBrooch, equipGuestBrooch, sendMusicBox, refreshCharacter, showBanner }: MusicBoxRewards,
) {
  const { voice, warpEffect } = audio;

  const [guestBrooch, setGuestBrooch] = useLocalStorage("world.musicbox-brooch", false);
  const claimTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearClaim = useCallback(() => {
    clearTimeout(claimTimer.current);
    claimTimer.current = undefined;
  }, []);
  const announceBrooch = useCallback(() => {
    showBanner(copy.broochTitle, copy.broochFound, "treasure");
  }, [copy, showBanner]);

  const handleReply = useCallback((reply: MusicBoxReplyMessage) => {
    if (reply.ok) refreshCharacter();
    if (claimTimer.current === undefined) return;
    if (reply.ok) {
      clearClaim();
      if (reply.reason === "granted") announceBrooch();
    } else if (!reply.retry) {
      clearClaim();
      say(copy.broochUnconfirmed);
    }
  }, [announceBrooch, clearClaim, copy, refreshCharacter, say]);

  const award = useCallback(() => {
    if (isGuest) {
      if (!guestBrooch) {
        setGuestBrooch(true);
        equipGuestBrooch();
        announceBrooch();
      }
      return;
    }
    if (ownsBrooch || claimTimer.current !== undefined) return;
    let attempts = 0;
    const claim = () => {
      // The game frame reports the last footstep before this first claim runs.
      const sent = attempts < 5 ? sendMusicBox() : "timeout";
      if (sent === "timeout" || sent === "unsupported") {
        clearClaim();
        refreshCharacter();
        say(sent === "unsupported" ? copy.broochUpdate : copy.broochUnconfirmed);
        return;
      }
      attempts++;
      claimTimer.current = setTimeout(claim, 1500);
    };
    claimTimer.current = setTimeout(claim, 0);
  }, [isGuest, guestBrooch, setGuestBrooch, equipGuestBrooch, announceBrooch, ownsBrooch,
    sendMusicBox, clearClaim, refreshCharacter, say, copy]);

  /** the tune's notes still to come (cancelled by any trip, so it can't ring on somewhere else) */
  const tuneTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stopTune = useCallback(() => {
    tuneTimers.current.forEach(clearTimeout);
    tuneTimers.current = [];
  }, []);
  /** the statue's wake chimes still to ring (they outlive the trip they start, but not the page) */
  const chimeTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      stopTune();
      clearClaim();
      chimeTimers.current.forEach(clearTimeout);
    },
    [stopTune, clearClaim],
  );

  /** The statue opened its eyes: a soft rising chime, and the warp's hum as the dream takes you. */
  const wake = useCallback(() => {
    voice("crystal", 79, 0.5);
    chimeTimers.current.push(
      setTimeout(() => voice("crystal", 84, 0.5), 160),
      setTimeout(() => voice("crystal", 91, 0.45), 320),
    );
    warpEffect("depart");
    say(copy.statueWakes);
  }, [voice, warpEffect, say, copy]);

  /** Inside: a link can bring you back from now on. */
  const enter = useCallback(() => {
    markFound("musicbox");
    warpEffect("arrive");
    showBanner(copy.regions.musicbox, copy.musicBoxArrive, "place");
  }, [warpEffect, showBanner, copy]);

  /** Any trip anywhere: the tune stops with it. */
  const leave = useCallback(() => {
    stopTune();
    clearClaim();
  }, [stopTune, clearClaim]);

  const handleMusicBox = useCallback(
    (event: MusicBoxEvent) => {
      // each right step already rings its tooth (the world plays it); only the end needs more
      if (event.kind !== "done") return;
      celebrate();
      say(copy.musicBoxDone);
      award();
      stopTune();
      let beat = 0;
      for (const [tooth, beats] of TUNE) {
        const midi = TEETH[tooth].midi;
        // an octave below sings along, the way a music box's bass teeth do
        tuneTimers.current.push(
          setTimeout(() => {
            voice("crystal", midi, 0.7);
            voice("crystal", midi - 12, 0.3);
          }, TUNE_LEAD_MS + beat * TUNE_BEAT_MS),
        );
        beat += beats;
      }
    },
    [celebrate, say, copy, award, stopTune, voice],
  );

  return { wake, enter, leave, handleMusicBox, handleReply, guestBrooch };
}
