import { MathUtils, type Vector3Like } from "three";
import { CAVE, CLIFF } from "../../engine/island";

const threshold = CLIFF.front + .35;
const archHeight = 4.6;

/** Blend the cave lighting and contact shadow as the player passes the strings. */
export function passageWeight(player: Vector3Like) {
  const depth = CLIFF.front - player.z;
  if (depth <= -4 || player.z < CAVE.back || player.y >= CLIFF.top) return 0;
  const margin = Math.min(player.x - CAVE.x0, CAVE.x1 - player.x);
  return MathUtils.smoothstep(margin, -.65, .12) * MathUtils.smoothstep(depth, -4, .4)
    * (1 - MathUtils.smoothstep(player.y, 4, CLIFF.top));
}

/** Below the stone arch. The upper trail crosses the same footprint. */
export function insidePassage({ x, y, z }: Vector3Like) {
  return x > CAVE.x0 && x < CAVE.x1 && z <= threshold && z >= CAVE.back && y < archHeight;
}

const inMouth = (x: number) => x > CAVE.x0 - .5 && x < CAVE.x1 + .5;

/** An outward view through the arch after stepping across the waterfall. */
export function lookingOutThroughArch({ x, y, z }: Vector3Like, eye: Vector3Like) {
  if (z <= threshold || y >= archHeight || eye.z >= threshold || !inMouth(x)) return false;
  const atArch = MathUtils.lerp(x, eye.x, (z - threshold) / (z - eye.z));
  return inMouth(atArch);
}
