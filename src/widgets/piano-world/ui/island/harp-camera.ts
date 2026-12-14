import { MathUtils, type Vector3, type Vector3Like } from "three";
import { CAVE, CAVE_PORTAL, CLIFF } from "../../engine/island";

/** Start ducking under the stone arch as the player brushes the harp strings. */
export function passageWeight(player: Vector3Like) {
  const depth = CLIFF.front - player.z;
  if (depth <= -4 || player.z < CAVE.back || player.y >= CLIFF.top) return 0;
  const margin = Math.min(player.x - CAVE.x0, CAVE.x1 - player.x);
  return MathUtils.smoothstep(margin, -.65, .12) * MathUtils.smoothstep(depth, -4, .4)
    * (1 - MathUtils.smoothstep(player.y, 4, CLIFF.top));
}

export function framePassage(eye: Vector3, look: Vector3, player: Vector3Like, weight: number) {
  // The lintel is low. Only lift the camera once it has cleared the arch.
  const inside = MathUtils.smoothstep(CLIFF.front - player.z, 6.9, 9.5);
  const center = CAVE_PORTAL.x;
  eye.x = MathUtils.lerp(eye.x, center + (player.x - center) * .28, weight);
  eye.y = MathUtils.lerp(eye.y, 2.36 + 2.3 * inside, weight);
  eye.z = MathUtils.lerp(eye.z, player.z + 6.6, weight);
  look.x = MathUtils.lerp(look.x, center + (player.x - center) * .72, weight);
  look.y = MathUtils.lerp(look.y, 1.63 + .34 * player.y, weight);
  look.z = MathUtils.lerp(look.z, player.z - 1.35, weight);
}
