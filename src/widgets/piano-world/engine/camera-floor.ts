import type { Ground } from "./physics";
import type { PlayerSim } from "./player";
import { cameraSupport, surface, type Terrain } from "./terrain";

export function createCameraFloor() {
  return { offset: 0, stairs: false, slope: false };
}

/** Resolve the view's walking level independently of the feet. Call after
 * collision and before a spring key can start the next jump. */
export function trackCameraFloor(
  state: ReturnType<typeof createCameraFloor>,
  terrain: Terrain,
  base: number,
  player: Pick<PlayerSim, "pos" | "restY" | "airborne" | "jumped" | "drifting">,
  ground: Pick<Ground, "height" | "solid">,
  landed: boolean,
) {
  const { x, y, z } = player.pos;
  if (player.drifting) return y;
  const support = cameraSupport(terrain, x, z, ground.height, ground.solid, base);
  let floor = base;
  if (support?.cameraFloor !== undefined) floor = support.cameraFloor;
  else if (support) {
    const direct = ground.solid !== null && support === terrain.solids[ground.solid];
    floor = direct ? ground.height : surface(support, x, z);
  }

  // Save a relative offset because lift travel moves restY even in mid-air.
  // A drum landing and the next takeoff share one frame.
  if (!player.airborne || landed) {
    state.offset = ground.height - floor;
    state.stairs = !!support?.stair;
    state.slope = !!support?.heightAt;
    return floor;
  }

  const takeoff = player.restY - state.offset;
  if (support?.heightAt || (state.slope && !support && Math.abs(takeoff - base) <= terrain.stepUp)) return floor;
  if (support?.stair) state.stairs = true;
  if (player.jumped && state.stairs) return Math.max(takeoff, floor);
  return takeoff;
}
