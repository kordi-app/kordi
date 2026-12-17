import { MathUtils, Vector3, type Vector3Like } from "three";
import { CLIFF, TOWER, BELFRY } from "../../engine/island";
import { fieldHeight } from "../../engine/meadow";
import { bankHeight } from "../../engine/yeoul";
import { terrainCameraBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";
import { insidePassage, passageWeight } from "./harp-camera";

/** Hills and the arched bridge continue under a jump. Reuse the current
 * ground sample, or look beneath a rock or railing to keep the same grade. */
export function countrysideFloor(
  region: "yeoul" | "meadow",
  { x, z }: Vector3Like,
  height: number,
  solid: number | null,
) {
  if (solid !== null && TERRAINS[region].solids[solid].heightAt) return height;
  return region === "meadow" ? fieldHeight(x, z) : Math.max(0, bankHeight(x, z));
}

export function createHallCamera() {
  return { yaw: 0, height: 0, verticalSpeed: 0, ready: false, chest: new Vector3() };
}

/** Compute the orbit from the damped heading. Interpolating eye positions across a turn
 * takes a shortcut through the middle of the orbit. */
export function followHall(
  state: ReturnType<typeof createHallCamera>,
  eye: Vector3,
  aim: Vector3,
  player: Vector3Like,
  floor: number,
  yaw: number,
  offset: Vector3Like,
  dt: number,
  mode: "hall" | "course" | "yeoul" | "meadow" = "hall",
) {
  const { x, y, z } = player;
  const turn = yaw - state.yaw;
  state.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (state.ready ? 1 - Math.exp(-dt * 12) : 1);
  const ground = Math.min(floor, y + 0.3);
  if (!state.ready) {
    state.height = ground;
    state.verticalSpeed = 0;
  } else if (mode === "hall") {
    // A hard distance clamp snapped the view to a new floor on contact.
    // Integrate a critically damped spring so velocity stays continuous
    // across landings, with about the same tracking delay on stairs and lifts.
    const rate = 22;
    const decay = Math.exp(-rate * dt);
    const offsetY = state.height - ground;
    const change = (state.verticalSpeed + rate * offsetY) * dt;
    state.height = ground + (offsetY + change) * decay;
    state.verticalSpeed = (state.verticalSpeed - rate * change) * decay;
  } else {
    // Course jumps ease onto higher steps, but keep up with long falls.
    state.height = MathUtils.damp(state.height, ground, 12, dt);
    state.height = MathUtils.clamp(state.height, mode === "course" ? -Infinity : ground - 0.32, ground + 0.32);
  }
  state.ready = true;
  const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
  const passage = mode === "hall" ? passageWeight(player) * MathUtils.smoothstep(CLIFF.front - z, -2.1, 2.8) : 0;
  const range = MathUtils.lerp(offset.z, 7, passage);
  eye.set(x + range * sin, state.height + MathUtils.lerp(offset.y, 5.1, passage), z + range * cos);
  aim.set(x - 1.2 * sin, state.height + MathUtils.lerp(0.6, 0.92, passage), z - 1.2 * cos);

  // Cutaways belong to the Hall interiors. A village rail is a movement barrier only.
  if (mode !== "hall") return 0.1;
  const tower = Math.abs(x - TOWER.x) < 9 && Math.abs(z - TOWER.z) < 21 && y < TOWER.top + BELFRY.height;
  const falls = x > CLIFF.x0 - 12 && x < CLIFF.x1 + 10 && z < CLIFF.front + 15 && z > CLIFF.back - 21;
  if (!tower && !falls) return 0.1;

  const pivot = state.chest.set(x, y + 1.42, z);
  const length = pivot.distanceTo(eye);
  // Remove only the near side of the passage. Its solid lining stays intact.
  if (insidePassage(player)) return length + 0.2;
  const dx = (eye.x - x) / length, dy = (eye.y - pivot.y) / length, dz = (eye.z - z) / length;
  const step = 0.18;
  for (let d = step; d <= length + step; d += step) {
    const at = Math.min(d, length);
    const px = x + dx * at, py = pivot.y + dy * at, pz = z + dz * at;
    const canopy = tower && py > TOWER.top + BELFRY.height - 0.38 &&
      Math.max(Math.abs(px - TOWER.x), Math.abs(pz - TOWER.z)) < TOWER.half + 0.35;
    if (canopy || terrainCameraBlocked(TERRAINS.island, px, py, pz, 0.19, "sightline")) {
      return Math.max(0.1, length - at + 0.95);
    }
  }
  return 0.1;
}
