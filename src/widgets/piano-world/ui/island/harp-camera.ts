import { MathUtils, type Vector3, type Vector3Like } from "three";
import { CAVE, CAVE_PORTAL, CLIFF } from "../../engine/island";
import { FOREST_STEPS } from "../../engine/summit";
import { CROSSING_Z, LOOKOUT } from "../../engine/falls-trail";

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
  // Let the view open over the spring, and give the little balcony a view
  // of the harp. Leave a player's hand-rotated camera free.
  const forward = MathUtils.smoothstep(eye.z - player.z, 10, 13);
  // Keep the turn visible below the first flight of stairs.
  const descent = FOREST_STEPS[0];
  if (player.y > 10 && player.x < -84 && player.z > descent.z - 4 && player.z < descent.z + 10) {
    const overlook = forward * (1 - MathUtils.smoothstep(Math.abs(player.x - descent.x), 1, 5))
      * MathUtils.smoothstep(player.z - descent.z, -3, -.7)
      * (1 - MathUtils.smoothstep(player.z - descent.z, 1, 9));
    eye.y += 9 * overlook;
    eye.z += 3 * overlook;
    look.z += 6.5 * overlook;
    look.y -= 3.8 * overlook;
    return;
  }
  if (player.y > CLIFF.top && Math.abs(player.z - CROSSING_Z) < 6) {
    const crest = forward * MathUtils.smoothstep(player.y, CLIFF.top, CLIFF.top + 3)
      * (1 - MathUtils.smoothstep(Math.abs(player.z - CROSSING_Z), 1.5, 6))
      * (1 - MathUtils.smoothstep(Math.abs(player.x - CAVE_PORTAL.x), 4, 12));
    eye.y += 3.8 * crest;
    look.y -= 1.7 * crest;
    return;
  }
  if (Math.abs(player.x - LOOKOUT.x) < 4 && Math.abs(player.z - LOOKOUT.z) < 3) {
    const balcony = forward * MathUtils.smoothstep(player.y, 1, 2.9)
      * (1 - MathUtils.smoothstep(Math.hypot(player.x - LOOKOUT.x, player.z - LOOKOUT.z), .6, 3.8));
    eye.y -= 2 * balcony;
    look.x -= 3.8 * balcony;
    look.y += 2.3 * balcony;
  }
  const distance = player.z - CLIFF.front;
  if (distance <= 3 || distance >= 23) return;
  const across = Math.abs(player.x - CAVE_PORTAL.x);
  const approach = (1 - MathUtils.smoothstep(player.y, 3, 6))
    * (1 - MathUtils.smoothstep(across, 2, 9)) * MathUtils.smoothstep(eye.z - player.z, 8, 13);
  const weight = MathUtils.smoothstep(distance, 3, 9) * (1 - MathUtils.smoothstep(distance, 10, 18)) * approach;
  look.y += 5.4 * weight;
  eye.y -= 3.2 * weight;
  eye.z += 2.6 * weight;
  // Clear the foreground organ pipes as the camera moves out of the grove.
  const grove = MathUtils.smoothstep(distance, 9.5, 15) * (1 - MathUtils.smoothstep(distance, 17, 23)) * approach;
  eye.z -= 5 * grove;
  eye.y += 1.6 * grove;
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
