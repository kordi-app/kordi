import { MathUtils, Vector3, type Vector3Like } from "three";
import { CAVE, CLIFF, TOWER, BELFRY } from "../../engine/island";
import { terrainCameraBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";

export function createHallCamera() {
  return { eye: new Vector3(), aim: new Vector3(), chest: new Vector3(), distance: Infinity };
}

/** Check the finished view after normal follow smoothing. Keep the free camera
 * separate so a blocked frame cannot steer the next frame's orbit. */
export function clearHallCamera(
  state: ReturnType<typeof createHallCamera>,
  eye: Vector3,
  aim: Vector3,
  player: Vector3Like,
  dt: number,
) {
  const { x, y, z } = player;
  const tower = Math.abs(x - TOWER.x) < 9 && Math.abs(z - TOWER.z) < 21 && y < TOWER.top + BELFRY.height;
  const falls = x > CLIFF.x0 - 12 && x < CLIFF.x1 + 10 && z < CLIFF.front + 15 && z > CLIFF.back - 21;
  if (!tower && !falls) {
    state.distance = Infinity;
    return 0;
  }
  const pivot = state.chest.set(x, y + 1.42, z);
  if (tower) {
    // The second lap sits directly above the first. Stay on the outside
    // of the rear wall, under the next flight and the belfry canopy.
    const behind =
      MathUtils.smoothstep(TOWER.z - z, TOWER.half - 1, TOWER.half + 0.3) *
      (1 - MathUtils.smoothstep(Math.abs(x - TOWER.x), TOWER.half + 0.9, TOWER.half + 3));
    eye.z -= Math.max(0, eye.z - Math.max(z + 0.18, TOWER.z - TOWER.half - 0.55)) * behind;
    if (behind) aim.z = Math.min(aim.z, eye.z - 0.85 * behind);
  }
  // Follow through the curtain under the lintel. Once inside, the water
  // and the strings remain behind the camera instead of covering the path.
  if (falls && y < CLIFF.top && x > CAVE.x0 && x < CAVE.x1 && z >= CAVE.back && z < CLIFF.front + 0.6) {
    const through = MathUtils.smoothstep(CLIFF.front - z, -0.6, 3.4);
    eye.z = MathUtils.lerp(eye.z, Math.min(eye.z, CLIFF.front - 0.28), through);
  }
  const length = pivot.distanceTo(eye);
  if (length < 0.01) return 0;
  const dx = (eye.x - x) / length,
    dy = (eye.y - pivot.y) / length,
    dz = (eye.z - z) / length;
  let limit = length;
  const step = 0.18;
  for (let d = step; d <= length + step; d += step) {
    const at = Math.min(d, length);
    const px = x + dx * at,
      py = pivot.y + dy * at,
      pz = z + dz * at;
    const canopy =
      tower &&
      py > TOWER.top + BELFRY.height - 0.38 &&
      Math.max(Math.abs(px - TOWER.x), Math.abs(pz - TOWER.z)) < TOWER.half + 0.35;
    if (canopy || terrainCameraBlocked(TERRAINS.island, px, py, pz, 0.19)) {
      limit = Math.max(0.08, at - step);
      break;
    }
  }
  state.distance = state.distance < limit ? MathUtils.damp(state.distance, limit, 4, dt) : limit;
  if (state.distance >= length) return 0;
  eye.lerpVectors(pivot, eye, state.distance / length);
  aim.lerp(pivot, 1 - state.distance / length);
  return Math.max(0, 2.85 - state.distance);
}
