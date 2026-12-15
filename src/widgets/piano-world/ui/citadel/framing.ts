import { MathUtils, type Vector3, type Vector3Like } from "three";
import { bays, flights } from "../../engine/citadel";

const { smoothstep, lerp } = MathUtils;
const near = (value: number, inner: number, outer: number) => 1 - smoothstep(Math.abs(value), inner, outer);

// Store a single slope per flight. A low camera following the player down
// into the canal otherwise crosses the steps rising behind the player.
const slopes = flights.map(({ treads, dx, dz }) => {
  const start = treads[0];
  const last = treads[treads.length - 1];
  const length = (last.x - start.x) * dx + (last.z - start.z) * dz;
  return { start, dx, dz, span: dx ? start.d : start.w, length, grade: (last.top - start.top) / length };
});

function clearSteps(eye: Vector3, player: Vector3Like, floor: number) {
  for (const { start, dx, dz, span, length, grade } of slopes) {
    const uphill = (eye.x - player.x) * dx + (eye.z - player.z) * dz;
    if (uphill <= 0) continue;
    const x = player.x - start.x, z = player.z - start.z;
    const along = x * dx + z * dz;
    if (along >= length || along + uphill <= 0) continue;
    const path = near(x * dz - z * dx, span / 2, span / 2 + 2);
    if (!path) continue;
    const base = start.top + grade * Math.max(0, along);
    const atEye = start.top + grade * Math.min(length + 4, along + uphill);
    const influence = path * near(floor - base, .4, 1.5)
      * smoothstep(along, -10, -5) * smoothstep(length - along, 0, 4);
    eye.y += Math.max(0, atEye + 3.4 - eye.y) * influence;
  }
}

// Follow the open side of each arch below the lintel. In a blind alley use a
// shorter, higher boom to look down past the obstruction without flipping yaw.
export function frameKeep(
  eye: Vector3,
  look: Vector3,
  player: Vector3Like,
  floor: number,
  portrait: boolean,
) {
  const { x, z } = player;
  const dx = eye.x - x;
  const dz = eye.z - z;
  const length = Math.max(0.001, Math.hypot(dx, dz));
  const approach = smoothstep(z, 38, 50) * near(x, 3, 9) * smoothstep(dz / length, -.8, -.2);
  const gate = near(floor - 12, .5, 3) * smoothstep(z, 18, 24) * (1 - smoothstep(z, 35, 42));
  const passage = near(x, 1.2, 3.3) * gate * near(dx / length, .2, .65);
  let low = Math.max(passage, 1 - smoothstep(floor, 6, 11));
  let roof = 0;
  let over = gate * (1 - near(x, 1.4, 3.4)) * near(x, 31, 36)
    * (1 - smoothstep(z, 30, 34)) * smoothstep(dz / length, .25, .85);
  for (const bay of bays) {
    const side = x - bay.x;
    const front = (z - bay.z) * bay.face;
    if (Math.abs(floor - bay.y) > 2 || Math.abs(side) > 18 || Math.abs(front) > 18) continue;
    const level = near(floor - bay.y, .5, 2);
    // A touch orbit can put a whole roof between the camera and the player
    // before reaching the door. Shorten the boom as it crosses that roof.
    const along = -(side * dx + (z - bay.z) * dz) / length;
    const across = (side * dz - (z - bay.z) * dx) / length;
    const behind = smoothstep(along, 1, 4) * near(along, 5, 16) * near(across, 3.2, 6);
    const weight = near(side, 2.8, 6) * near(front, 3.6, 9.5) * level;
    const open = smoothstep(bay.face * dz / length, .5, .93) * smoothstep(front, -3, -1.3);
    low = Math.max(low, weight * open);
    roof = Math.max(roof, behind * level);
    over = Math.max(over, weight * (1 - open));
  }
  // At the gate the two round towers overlap the back corners of the galleries.
  const byTower = near(Math.abs(x) - 10.4, 2, 5) * near(z - 34, 4.5, 8) * near(floor - 12, .5, 2);
  const clearance = lerp(length - 4.5 * low, 6.5, roof);
  let distance = lerp(clearance, 2.3 - 1.67 * byTower, over) + (portrait ? 22 : 12) * approach;
  let height = lerp(eye.y - floor - 6.6 * low * (1 - roof), 11.5, over) + (portrait ? 5 : 1.5) * approach;
  // Looking back up the canal flight, pass below the gate tower (base
  // 11.5), then draw the camera through its south edge before rising.
  const reverse = near(x - 12, 3, 5) * smoothstep(-dz / length, .1, .55) * smoothstep(z, 34, 40);
  if (reverse > 0) {
    const outside = z - 38.4;
    const limit = Math.max(7.6, outside) / (-dz / length);
    distance = lerp(distance, Math.min(distance, limit), reverse * smoothstep(z, 36, 46));
    const below = (1 - smoothstep(outside, 7.6, 14)) * (1 - smoothstep(floor, 10.5, 12));
    height = lerp(height, Math.min(height, 10.65 - floor), reverse * below);
    look.y += 1.55 * reverse * below * smoothstep(floor, 6, 10);
  }
  eye.set(x + distance * dx / length, floor + height, z + distance * dz / length);
  clearSteps(eye, player, floor);
  look.y += .7 * low * (1 - over) + (portrait ? 8 : 6.8) * approach;
}
