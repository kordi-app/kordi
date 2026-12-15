import { MathUtils, Vector3, type Vector3Like } from "three";
import { CAVE, CLIFF, TOWER, BELFRY } from "../../engine/island";
import { terrainCameraBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";

export function createHallCamera() {
  return { eye: new Vector3(), aim: new Vector3(), chest: new Vector3(), distance: Infinity, localScale: 1 };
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
  state.localScale = 1;
  const { x, y, z } = player;
  const tower = Math.abs(x - TOWER.x) < 9 && Math.abs(z - TOWER.z) < 21 && y < TOWER.top + BELFRY.height;
  const falls = x > CLIFF.x0 - 12 && x < CLIFF.x1 + 10 && z < CLIFF.front + 15 && z > CLIFF.back - 21;
  if (!tower && !falls) {
    state.distance = Infinity;
    return 0;
  }
  const pivot = state.chest.set(x, y + 1.42, z);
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
  const radius = 0.19;
  for (let d = step; d <= length + step; d += step) {
    const at = Math.min(d, length);
    const px = x + dx * at,
      py = pivot.y + dy * at,
      pz = z + dz * at;
    const canopy =
      tower &&
      py > TOWER.top + BELFRY.height - 0.38 &&
      Math.max(Math.abs(px - TOWER.x), Math.abs(pz - TOWER.z)) < TOWER.half + 0.35;
    if (canopy || terrainCameraBlocked(TERRAINS.island, px, py, pz, radius, "sightline")) {
      limit = Math.max(0.08, at - step);
      break;
    }
  }
  // Damp only an actual return from contact. A free orbit can change length
  // slightly as the follow target catches up with a running player.
  const reach = state.distance < limit ? MathUtils.damp(state.distance, limit, 4, dt) : limit;
  state.distance = limit === length && length - reach < 0.001 ? Infinity : reach;
  // A post crossing the sightline leaves the orbit untouched. Check the
  // actual eye separately, including while it is returning from a wall.
  let distance = Math.min(length, state.distance);
  while (
    distance > 0.08 &&
    terrainCameraBlocked(TERRAINS.island, x + dx * distance, pivot.y + dy * distance, z + dz * distance, radius)
  ) {
    distance = Math.max(0.08, distance - step);
  }
  if (distance >= length) return 0;
  // Move both ends by the same fraction to preserve the requested pitch and yaw.
  eye.lerpVectors(pivot, eye, distance / length);
  aim.lerp(pivot, 1 - distance / length);
  if (tower) {
    // Keep the portrait centred on the real chest in the narrow stairwell.
    // Pushing the model back along the view would put it beyond the handrail.
    const portrait = 3.6;
    state.localScale = MathUtils.clamp(distance / portrait, 0.1, 1);
    return Math.max(0, portrait * state.localScale - distance);
  }
  return Math.max(0, 2.85 - distance);
}
