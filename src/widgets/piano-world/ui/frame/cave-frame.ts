import * as THREE from "three";
import { startCave, stepCave, type CaveStep } from "../../engine/cave";
import { groundAt } from "../../engine/physics";
import { placePlayer } from "../../engine/player";
import type { FrameContext } from "./context";

/** The cave's light follows the cosmic crown: this fast to come up (and to fade if you take it off) */
const CAVE_LIGHT_RATE = 0.9;
const REST_GLOW = "#ffcf7a";

export interface CaveFrame {
  /** when I came in (scene clock), for the necklace's wait */
  since: number;
  /** this frame's circumstances, refilled every frame */
  step: CaveStep;
}

export const createCaveFrame = (): CaveFrame => ({
  since: 0,
  step: { grounded: false, crowned: false, hasNecklace: false, stayed: 0 },
});

/** Coming into the cave: a fresh visit, and dark until the crown's light fills it */
export function enterCave(state: CaveFrame, light: { current: number }, now: number) {
  startCave();
  state.since = now;
  light.current = 0;
}

/**
 * The cave, after you've moved: a star rest wakes, the abyss gives you back at
 * it (or, before you've woken it, where you came in), the altar hands over the
 * necklace; and the place's light follows the cosmic crown (`light` is shared
 * with the cave's renderer).
 */
export function stepCaveFrame(
  ctx: FrameContext,
  state: CaveFrame,
  light: { current: number },
  { cosmicCrown, hasNecklace }: { cosmicCrown: boolean; hasNecklace: boolean },
  { scene, hemi }: { scene: THREE.Scene; hemi: THREE.HemisphereLight | null },
) {
  const { s, now, dt, region, events, fx } = ctx;
  const { step } = state;
  step.grounded = !s.airborne;
  step.crowned = cosmicCrown;
  step.hasNecklace = hasNecklace;
  step.stayed = now - state.since;
  for (const event of stepCave(s.pos.x, s.pos.y, s.pos.z, step)) {
    if (event.kind === "fell") {
      // the abyss gives you back at the star rest you woke, or where you came in
      placePlayer(s, event.to.x, groundAt(region, event.to.x, event.to.z, 0).height, event.to.z);
      fx?.ripple(s.pos.x, s.pos.y, s.pos.z, REST_GLOW);
    } else if (event.kind === "rest") {
      fx?.ripple(s.pos.x, s.pos.y, s.pos.z, REST_GLOW);
      fx?.notes(s.pos.x, s.pos.y, s.pos.z, REST_GLOW);
    } else {
      fx?.confetti(s.pos.x, s.pos.y, s.pos.z);
    }
    events.onCave(event);
  }
  const want = cosmicCrown ? 1 : 0;
  light.current += Math.min(Math.max(want - light.current, -dt * CAVE_LIGHT_RATE), dt * CAVE_LIGHT_RATE);
  lightCave(scene, hemi, region.theme, light.current);
}

/**
 * The cave's air follows its light: in the dark the fog closes right in; in
 * the crown's starlight it draws back and the sky light comes up a little.
 */
function lightCave(
  scene: THREE.Scene,
  hemi: THREE.HemisphereLight | null,
  theme: { fog: readonly [number, number]; ambient: number },
  level: number,
) {
  if (scene.fog instanceof THREE.Fog) {
    // The camera is already some distance from the player: keep nearby
    // stone readable without increasing the crown's maximum sight range.
    scene.fog.near = theme.fog[0] + 3 + 3 * level;
    scene.fog.far = theme.fog[1] + 5 + 19 * level;
  }
  if (hemi) hemi.intensity = theme.ambient + 0.4 * level;
}
