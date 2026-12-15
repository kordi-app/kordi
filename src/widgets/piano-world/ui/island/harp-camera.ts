import { MathUtils, type Vector3Like } from "three";
import { CAVE, CLIFF } from "../../engine/island";

/** Blend the cave lighting and contact shadow as the player passes the strings. */
export function passageWeight(player: Vector3Like) {
  const depth = CLIFF.front - player.z;
  if (depth <= -4 || player.z < CAVE.back || player.y >= CLIFF.top) return 0;
  const margin = Math.min(player.x - CAVE.x0, CAVE.x1 - player.x);
  return MathUtils.smoothstep(margin, -.65, .12) * MathUtils.smoothstep(depth, -4, .4)
    * (1 - MathUtils.smoothstep(player.y, 4, CLIFF.top));
}
