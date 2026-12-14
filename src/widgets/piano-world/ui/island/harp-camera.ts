import { MathUtils, type Vector3, type Vector3Like } from "three";
import { CAVE, CAVE_PORTAL, CLIFF } from "../../engine/island";

/** The rear of the passage sticks out six metres beyond the rest of the ridge.
 * Pull in on the exposed side of each wall and leave an outward orbit alone. */
export function clearRavineCamera(eye: Vector3, look: Vector3, player: Vector3Like, ground: number) {
  if (player.z > CLIFF.back + 1 || ground >= CLIFF.top || eye.z <= player.z) return;
  if (player.z >= CAVE.back && player.x >= CAVE.x0 && player.x <= CAVE.x1) return;
  const below = 1 - MathUtils.smoothstep(ground, CLIFF.top - 2, CLIFF.top);
  const previousZ = eye.z;
  const avoid = (left: number, right: number, back: number) => {
    const beyond = Math.max(left - player.x, player.x - right);
    const weight = MathUtils.smoothstep(back - player.z, -.9, .2)
      * (1 - MathUtils.smoothstep(beyond, .7, 4.2)) * below;
    const limit = Math.max(player.z, back - 1.25);
    eye.z -= Math.max(0, eye.z - limit) * weight;
  };
  avoid(CLIFF.x0, CLIFF.x1, CLIFF.back);
  avoid(CAVE.x0 - 4, CAVE.x1 + 4, CAVE.back - 2);
  // The smoothed target can trail the eye when running north against the wall.
  // Keep a forward sight line so camera-relative movement never flips.
  if (eye.z < previousZ) look.z = Math.min(look.z, eye.z - .85);
}

/** Lift the sight line on the centre approach so the crest and pool share the frame. */
export function frameFalls(eye: Vector3, look: Vector3, player: Vector3Like) {
  const distance = player.z - CLIFF.front;
  if (distance <= 3 || distance >= 24) return;
  const across = Math.abs(player.x - CAVE_PORTAL.x);
  const weight = MathUtils.smoothstep(distance, 3, 10) * (1 - MathUtils.smoothstep(distance, 14, 24))
    * (1 - MathUtils.smoothstep(player.y, 3, 6))
    * (1 - MathUtils.smoothstep(across, 2, 9)) * MathUtils.smoothstep(eye.z - player.z, 8, 13);
  look.y += 4.96 * weight;
  eye.y -= 2.75 * weight;
}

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
