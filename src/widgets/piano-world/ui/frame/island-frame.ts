import { enterSummit, GATE, stepSummit } from "../../engine/summit";
import { islandHits } from "../../engine/island";
import { readStored, writeStored } from "@/shared/lib/storage";
import { enterFallsTrail, fallsLift, LIFT, stepFallsLift, SUMMIT } from "../../engine/falls-trail";
import type { Landing } from "../../engine/player";
import { stepSkyPads } from "../../engine/sky-island";
import { STATUE, createStatueSit, resetStatue, stepStatue, type StatueSit } from "../../engine/statue";
import { createWade, resetWade, stepWade, type Wade } from "../../engine/water";
import type { FrameContext } from "./context";

/** The statue's dream, in the colour of its mirror stone's light */
const DREAM_GLOW = "#ffe9a8";
const SCORE_KEY = "world.falls-score";
const PATH_KEY = "world.falls-passage";
const LIFT_KEY = "world.harp-lift";

export interface IslandFrame {
  /** sitting before the dreaming statue */
  statue: StatueSit;
  /** in the water: the rings my feet leave on it */
  wade: Wade;
}

export const createIslandFrame = (): IslandFrame => ({ statue: createStatueSit(), wade: createWade() });

/** A fresh arrival on the island: the statue is asleep, and no half-finished sit carries over */
export function enterIsland(state: IslandFrame) {
  enterSummit(readStored<unknown>(SCORE_KEY, false) === true, readStored<unknown>(PATH_KEY, false) === true);
  enterFallsTrail(readStored<unknown>(LIFT_KEY, false) === true);
  resetStatue(state.statue);
  resetWade(state.wade);
}

/**
 * The island's secrets and toys, after you've moved: drums beat when you land
 * on them, the sky island's star pads light under your feet, and the dreaming
 * statue wakes for whoever sits out its dream on the mirror stone; wading
 * through water leaves rings on it (the water's shader draws them). (The cat's
 * spot needs nothing here: it is an ordinary, undrawn portal — regions.ts.)
 */
export function stepIslandFrame(
  ctx: FrameContext,
  state: IslandFrame,
  { landing, sitting, skyClock, midi }: { midi: number | null; landing: Landing | null; sitting: boolean; skyClock: number },
) {
  const { s, now, region, events, fx } = ctx;
  const grounded = !s.airborne;
  const discovery = stepSummit(s.pos, grounded, midi);
  if (discovery) {
    const opened = discovery === "open";
    writeStored(opened ? PATH_KEY : SCORE_KEY, true);
    const at = opened ? GATE : s.pos;
    events.onVoice("crystal", opened ? 91 : 88, .72);
    fx?.notes(at.x, s.pos.y + .4, at.z, DREAM_GLOW);
    if (opened) fx?.confetti(at.x, s.pos.y + 1, at.z);
  }
  const ride = stepFallsLift(s.pos, grounded, ctx.dt, now);
  if (fallsLift.direction || ride === "arrive") s.restY = s.pos.y;
  if (ride) {
    if (ride === "unlock") writeStored(LIFT_KEY, true);
    const high = s.pos.y > SUMMIT / 2;
    events.onVoice("harp", ride === "unlock" ? 88 : high ? 79 : 67, .75);
    fx?.notes(LIFT.x, s.pos.y + .25, LIFT.z, DREAM_GLOW);
    fx?.ripple(LIFT.x, s.pos.y + .03, LIFT.z, DREAM_GLOW);
  }
  // drums: every landing is a beat
  const drum = landing?.solid?.bounce ? landing.solid : null;
  if (drum && landing) {
    if (drum.sound) events.onVoice(drum.sound.voice, drum.sound.midi, Math.min(1, 0.45 + landing.impact / 18));
    if (drum.tag) islandHits.set(drum.tag, now);
    fx?.notes(s.pos.x, s.pos.y, s.pos.z, region.theme.accent);
  }
  for (const event of stepSkyPads(s.pos.x, s.pos.y, s.pos.z, skyClock, grounded)) {
    if (event.kind === "pad") fx?.notes(s.pos.x, s.pos.y, s.pos.z, "#ffe9a8");
    else fx?.confetti(s.pos.x, s.pos.y, s.pos.z);
    events.onSky(event);
  }
  // water: a splash ring on stepping or landing in it, a trail of rings while wading
  stepWade(state.wade, s.pos.x, s.pos.y, s.pos.z, grounded, now);
  // the dreaming statue: sit as it sits, and it takes you into its dream
  const dream = stepStatue(state.statue, s.pos.x, s.pos.z, sitting, grounded, now);
  if (dream === "woke") {
    fx?.ripple(s.pos.x, s.pos.y, s.pos.z, DREAM_GLOW);
    fx?.notes(STATUE.x, 3, STATUE.z, DREAM_GLOW);
    events.onStatueWake();
  } else if (dream === "go") {
    events.onPortal("musicbox");
  }
}
