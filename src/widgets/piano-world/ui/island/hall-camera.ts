import { MathUtils, Vector3, type Vector3Like } from "three";
import { CAVE, CLIFF, TOWER, BELFRY } from "../../engine/island";
import { terrainCameraBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";

export function createHallCamera() {
  return { yaw: 0, height: 0, ready: false, chest: new Vector3() };
}

/** Keep the whole orbit rigid. Interpolating eye positions across a turn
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
) {
  const { x, y, z } = player;
  const turn = yaw - state.yaw;
  state.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (state.ready ? 1 - Math.exp(-dt * 12) : 1);
  const ground = Math.min(floor, y + 0.3);
  state.height = state.ready ? MathUtils.damp(state.height, ground, 12, dt) : ground;
  state.height = MathUtils.clamp(state.height, ground - 0.32, ground + 0.32);
  state.ready = true;
  const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
  eye.set(x + offset.z * sin, state.height + offset.y, z + offset.z * cos);
  aim.set(x - 1.2 * sin, state.height + 0.6, z - 1.2 * cos);

  const tower = Math.abs(x - TOWER.x) < 9 && Math.abs(z - TOWER.z) < 21 && y < TOWER.top + BELFRY.height;
  const falls = x > CLIFF.x0 - 12 && x < CLIFF.x1 + 10 && z < CLIFF.front + 15 && z > CLIFF.back - 21;
  if (!tower && !falls) return 0.1;

  const pivot = state.chest.set(x, y + 1.42, z);
  const length = pivot.distanceTo(eye);
  const dx = (eye.x - x) / length, dy = (eye.y - pivot.y) / length, dz = (eye.z - z) / length;
  // The cascade is animated and has no collider. Start the visible part of
  // the passage behind the water once the player enters the arch.
  if (falls && y < 4.6 && x > CAVE.x0 && x < CAVE.x1 && z <= CLIFF.front && z >= CAVE.back && dz > 0) {
    // Deeper in the cave the overhanging rock is closer than the water.
    return length - Math.min(1.15, Math.max(0, CLIFF.front - z - 0.6) / dz);
  }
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
